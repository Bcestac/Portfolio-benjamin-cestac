const DEFAULT_FROM = 'Portfolio <onboarding@resend.dev>';
const DEFAULT_TO = 'bcestac12@gmail.com';
const RESEND_ENDPOINT = 'https://api.resend.com/emails';

const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 254;
const SUBJECT_MAX_LENGTH = 150;
const MESSAGE_MIN_LENGTH = 5;
const MESSAGE_MAX_LENGTH = 5000;

export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_MAX_BUCKETS = 500;

const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;
const HEADER_BREAK_PATTERN = /[\r\n]/;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  saturated?: boolean;
}

export interface RateLimiterOptions {
  windowMs?: number;
  maxRequests?: number;
  maxBuckets?: number;
}

export interface RateLimiter {
  check(key: string, now: number): RateLimitResult;
  size(): number;
  clear(): void;
}

export interface ContactRequestOptions {
  /**
   * Trusted client IP supplied by the hosting platform (for example, AWS API Gateway v2
   * `requestContext.http.sourceIp`). When provided, forwarded headers are not consulted.
   */
  clientIp?: string;
  /** Optional clock provider for deterministic tests. */
  now?: () => number;
  /** Optional rate limiter instance (defaults to the module-level per-instance limiter). */
  rateLimiter?: RateLimiter;
}

/**
 * Best-effort, per-instance in-memory rate limiter.
 *
 * Scope: state lives in the memory of a single warm serverless instance (Vercel Function
 * or AWS Lambda container). On AWS, shared cross-instance throttling is configured on the
 * HTTP API Gateway stage (`DefaultRouteSettings`).
 *
 * Saturation policy: storage is strictly capped at `maxBuckets`. Unexpired buckets are
 * never evicted early, preventing IP-flood attacks from evicting rate-limited clients.
 * When all buckets are active, new untracked keys fail closed with 429 and a `Retry-After`
 * header derived from the earliest active bucket expiration.
 */
export function createRateLimiter(options: RateLimiterOptions = {}): RateLimiter {
  const windowMs = options.windowMs ?? RATE_LIMIT_WINDOW_MS;
  const maxRequests = options.maxRequests ?? RATE_LIMIT_MAX_REQUESTS;
  const maxBuckets = Math.max(1, options.maxBuckets ?? RATE_LIMIT_MAX_BUCKETS);

  const store = new Map<string, RateLimitBucket>();
  let earliestResetAt: number | null = Number.POSITIVE_INFINITY;

  function pruneExpired(now: number): void {
    let nextEarliest = Number.POSITIVE_INFINITY;
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      } else if (entry.resetAt < nextEarliest) {
        nextEarliest = entry.resetAt;
      }
    }
    earliestResetAt = nextEarliest;
  }

  return {
    check(key: string, now: number): RateLimitResult {
      const current = store.get(key);
      if (current) {
        if (current.resetAt <= now) {
          const wasEarliest = earliestResetAt !== null && current.resetAt <= earliestResetAt;
          const resetAt = now + windowMs;
          store.delete(key);
          store.set(key, { count: 1, resetAt });
          if (wasEarliest) {
            earliestResetAt = null;
          } else if (earliestResetAt !== null && resetAt < earliestResetAt) {
            earliestResetAt = resetAt;
          }
          return { allowed: true, retryAfterSec: 0 };
        }

        if (current.count >= maxRequests) {
          const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
          return { allowed: false, retryAfterSec };
        }

        current.count += 1;
        return { allowed: true, retryAfterSec: 0 };
      }

      if (store.size >= maxBuckets) {
        if (
          earliestResetAt === null ||
          earliestResetAt === Number.POSITIVE_INFINITY ||
          now >= earliestResetAt
        ) {
          pruneExpired(now);
        }

        if (store.size >= maxBuckets) {
          const retryAfterSec = Math.max(
            1,
            Math.ceil(((earliestResetAt ?? now + windowMs) - now) / 1000),
          );
          return { allowed: false, retryAfterSec, saturated: true };
        }
      }

      const resetAt = now + windowMs;
      store.set(key, { count: 1, resetAt });
      if (earliestResetAt !== null && resetAt < earliestResetAt) {
        earliestResetAt = resetAt;
      }
      return { allowed: true, retryAfterSec: 0 };
    },

    size(): number {
      return store.size;
    },

    clear(): void {
      store.clear();
      earliestResetAt = Number.POSITIVE_INFINITY;
    },
  };
}

const defaultRateLimiter = createRateLimiter();

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function methodNotAllowed(): Response {
  return jsonResponse({ error: 'method_not_allowed' }, 405, {
    Allow: 'POST',
  });
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

function buildEmailText(data: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): string {
  return [
    'New message from portfolio contact form',
    '---------------------------------------',
    `From: ${data.name} <${data.email}>`,
    `Subject: ${data.subject}`,
    '',
    data.message,
  ].join('\n');
}

function buildEmailHtml(data: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): string {
  const safeName = escapeHtml(data.name);
  const safeEmail = escapeHtml(data.email);
  const safeSubject = escapeHtml(data.subject);
  const safeMessage = escapeHtml(data.message).replace(/\r\n|\r|\n/g, '<br />');

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<body style="margin:0;padding:24px;background:#080b12;color:#f1f5f9;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:14px;line-height:1.6;">',
    '  <div style="max-width:600px;margin:0 auto;background:#0f1623;border:1px solid #243247;border-radius:4px;overflow:hidden;">',
    '    <div style="padding:14px 20px;border-bottom:1px solid #243247;color:#60a5fa;font-weight:600;">',
    '      contact@benjamin.cestac ~ $ incoming-message',
    '    </div>',
    '    <div style="padding:20px;">',
    '      <p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;">From</p>',
    `      <p style="margin:0 0 16px;color:#f1f5f9;">${safeName} &lt;${safeEmail}&gt;</p>`,
    '      <p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;">Subject</p>',
    `      <p style="margin:0 0 16px;color:#f1f5f9;">${safeSubject}</p>`,
    '      <p style="margin:0 0 8px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;">Message</p>',
    `      <div style="padding:14px 16px;background:#080b12;border:1px solid #243247;border-radius:2px;color:#f1f5f9;">${safeMessage}</div>`,
    '    </div>',
    '  </div>',
    '</body>',
    '</html>',
  ].join('\n');
}

export async function handleContactPost(
  request: Request,
  options?: ContactRequestOptions,
): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const payload = rawBody as Record<string, unknown>;

  // Honeypot: silently succeed without sending email when filled
  if (payload['website'] !== undefined && payload['website'] !== null) {
    if (typeof payload['website'] !== 'string' || payload['website'].trim().length > 0) {
      return jsonResponse({ ok: true }, 200);
    }
  }

  const rawName = payload['name'];
  const rawEmail = payload['email'];
  const rawSubject = payload['subject'];
  const rawMessage = payload['message'];

  if (typeof rawName !== 'string') {
    return jsonResponse({ error: 'invalid_name' }, 400);
  }
  const name = rawName.trim();
  if (!name || name.length > NAME_MAX_LENGTH || HEADER_BREAK_PATTERN.test(name)) {
    return jsonResponse({ error: 'invalid_name' }, 400);
  }

  if (typeof rawEmail !== 'string') {
    return jsonResponse({ error: 'invalid_email' }, 400);
  }
  const email = rawEmail.trim();
  if (
    !email ||
    email.length > EMAIL_MAX_LENGTH ||
    HEADER_BREAK_PATTERN.test(email) ||
    !EMAIL_PATTERN.test(email)
  ) {
    return jsonResponse({ error: 'invalid_email' }, 400);
  }

  if (typeof rawSubject !== 'string') {
    return jsonResponse({ error: 'invalid_subject' }, 400);
  }
  const subject = rawSubject.trim();
  if (!subject || subject.length > SUBJECT_MAX_LENGTH || HEADER_BREAK_PATTERN.test(subject)) {
    return jsonResponse({ error: 'invalid_subject' }, 400);
  }

  if (typeof rawMessage !== 'string') {
    return jsonResponse({ error: 'invalid_message' }, 400);
  }
  const message = rawMessage.trim();
  if (!message) {
    return jsonResponse({ error: 'invalid_message' }, 400);
  }
  if (message.length < MESSAGE_MIN_LENGTH) {
    return jsonResponse({ error: 'message_too_short' }, 400);
  }
  if (message.length > MESSAGE_MAX_LENGTH) {
    return jsonResponse({ error: 'message_too_long' }, 400);
  }

  const clientIp =
    options?.clientIp !== undefined
      ? options.clientIp.trim() || 'unknown'
      : extractClientIp(request);
  const limiter = options?.rateLimiter ?? defaultRateLimiter;
  const now = options?.now ? options.now() : Date.now();
  const rate = limiter.check(clientIp, now);
  if (!rate.allowed) {
    return jsonResponse({ error: 'rate_limited' }, 429, {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const apiKey = process.env['RESEND_API_KEY']?.trim();
  if (!apiKey) {
    console.error('[contact] RESEND_API_KEY is not configured');
    return jsonResponse({ error: 'server_error' }, 500);
  }

  const from = process.env['CONTACT_FROM']?.trim() || DEFAULT_FROM;
  const to = process.env['CONTACT_TO']?.trim() || DEFAULT_TO;

  try {
    const resendResponse = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: `[Portfolio] ${subject}`,
        text: buildEmailText({ name, email, subject, message }),
        html: buildEmailHtml({ name, email, subject, message }),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!resendResponse.ok) {
      console.error('[contact] Resend API error:', resendResponse.status);
      return jsonResponse({ error: 'server_error' }, 502);
    }

    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    const errorName = error instanceof Error ? error.name : 'unknown';
    console.error('[contact] Resend request failed:', errorName);
    return jsonResponse({ error: 'server_error' }, 502);
  }
}

export function POST(request: Request): Promise<Response> {
  return handleContactPost(request);
}

export function GET(): Response {
  return methodNotAllowed();
}

export function PUT(): Response {
  return methodNotAllowed();
}

export function PATCH(): Response {
  return methodNotAllowed();
}

export function DELETE(): Response {
  return methodNotAllowed();
}

export function HEAD(): Response {
  return methodNotAllowed();
}

export function OPTIONS(): Response {
  return methodNotAllowed();
}
