import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  DELETE,
  GET,
  POST,
  RATE_LIMIT_MAX_BUCKETS,
  createRateLimiter,
  escapeHtml,
  handleContactPost,
} from '../../api/contact.ts';

const originalFetch = globalThis.fetch;
const originalKey = process.env.RESEND_API_KEY;
const originalFrom = process.env.CONTACT_FROM;
const originalTo = process.env.CONTACT_TO;

let ipCounter = 1;
function nextIp() {
  ipCounter += 1;
  return `198.51.100.${ipCounter}`;
}

function makePostRequest(body, ip = nextIp()) {
  return new Request('http://localhost:3001/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const VALID_PAYLOAD = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Rate test',
  message: 'Testing bounded per-instance rate limiting.',
  website: '',
};

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalKey;
  if (originalFrom === undefined) delete process.env.CONTACT_FROM;
  else process.env.CONTACT_FROM = originalFrom;
  if (originalTo === undefined) delete process.env.CONTACT_TO;
  else process.env.CONTACT_TO = originalTo;
});

describe('api/contact', () => {
  it('escapes HTML special characters safely', () => {
    assert.equal(
      escapeHtml('<script>alert("x" & \'y\')</script>'),
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;',
    );
  });

  it('rejects non-POST methods with 405 and Allow: POST', async () => {
    for (const fn of [GET, DELETE]) {
      const res = fn();
      assert.equal(res.status, 405);
      assert.equal(res.headers.get('allow'), 'POST');
      assert.deepEqual(await res.json(), { error: 'method_not_allowed' });
    }
  });

  it('rejects malformed JSON with 400 invalid_json', async () => {
    const res = await POST(makePostRequest('{broken'));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'invalid_json' });
  });

  it('silently accepts honeypot submissions without calling Resend', async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    };

    const res = await POST(
      makePostRequest({
        name: 'Bot',
        email: 'bot@example.com',
        subject: 'Spam',
        message: 'Buy stuff now',
        website: 'https://spam.example',
      }),
    );

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(fetchCalled, false);
  });

  it('validates required fields, email format, lengths, and header injection', async () => {
    const cases = [
      [{ name: '', email: 'a@b.co', subject: 'Hi', message: 'Hello world' }, 'invalid_name'],
      [
        { name: 'Ada\nBcc:x@y.com', email: 'a@b.co', subject: 'Hi', message: 'Hello world' },
        'invalid_name',
      ],
      [{ name: 'Ada', email: 'bad-email', subject: 'Hi', message: 'Hello world' }, 'invalid_email'],
      [{ name: 'Ada', email: 'ada@example..com', subject: 'Hi', message: 'Hello world' }, 'invalid_email'],
      [{ name: 'Ada', email: 'ada@example.c0m', subject: 'Hi', message: 'Hello world' }, 'invalid_email'],
      [{ name: 'Ada', email: 'a@b.com,c@d.com', subject: 'Hi', message: 'Hello world' }, 'invalid_email'],
      [
        { name: 'Ada', email: 'a@b.co', subject: 'Hi\r\nInjected', message: 'Hello world' },
        'invalid_subject',
      ],
      [{ name: 'Ada', email: 'a@b.co', subject: 'Hi', message: 'abc' }, 'message_too_short'],
      [
        { name: 'Ada', email: 'a@b.co', subject: 'Hi', message: 'x'.repeat(5001) },
        'message_too_long',
      ],
    ];

    for (const [payload, expectedError] of cases) {
      const res = await POST(makePostRequest(payload));
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: expectedError });
    }
  });

  it('returns 500 server_error when RESEND_API_KEY is missing', async () => {
    delete process.env.RESEND_API_KEY;
    const res = await POST(
      makePostRequest({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        subject: 'Project inquiry',
        message: 'Hello Benjamin, let us talk about a project.',
        website: '',
      }),
    );

    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'server_error' });
  });

  it('sends escaped HTML + text email through Resend and returns 200 ok', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    delete process.env.CONTACT_FROM;
    delete process.env.CONTACT_TO;

    let capturedUrl = '';
    let capturedInit = null;
    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ id: 'msg_123' }), { status: 200 });
    };

    const res = await POST(
      makePostRequest({
        name: '<b>Ada</b>',
        email: 'ada@example.com',
        subject: 'Hello <world>',
        message: 'Line 1\n<script>alert(1)</script>',
        website: '',
      }),
    );

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(capturedUrl, 'https://api.resend.com/emails');
    assert.equal(capturedInit.headers.Authorization, 'Bearer test_placeholder_key');

    const sentBody = JSON.parse(capturedInit.body);
    assert.equal(sentBody.from, 'Portfolio <onboarding@resend.dev>');
    assert.deepEqual(sentBody.to, ['bcestac12@gmail.com']);
    assert.equal(sentBody.reply_to, 'ada@example.com');
    assert.equal(sentBody.subject, '[Portfolio] Hello <world>');
    assert.ok(sentBody.html.includes('&lt;b&gt;Ada&lt;/b&gt;'));
    assert.ok(sentBody.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!sentBody.html.includes('<script>'));
  });

  it('returns 502 server_error without leaking Resend details on upstream failure', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: 'Internal secret detail from Resend' }), {
        status: 403,
      });

    const res = await POST(
      makePostRequest({
        name: 'Ada',
        email: 'ada@example.com',
        subject: 'Hello',
        message: 'Checking error handling behavior.',
        website: '',
      }),
    );

    assert.equal(res.status, 502);
    const body = await res.json();
    assert.deepEqual(body, { error: 'server_error' });
    assert.ok(!JSON.stringify(body).includes('Resend'));
  });

  it('rate-limits repeated requests from the same IP with 429 and Retry-After', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    let resendCalls = 0;
    globalThis.fetch = async () => {
      resendCalls += 1;
      return new Response(JSON.stringify({ id: 'ok' }), { status: 200 });
    };

    const ip = nextIp();

    for (let i = 0; i < 5; i += 1) {
      const res = await POST(makePostRequest(VALID_PAYLOAD, ip));
      assert.equal(res.status, 200);
    }

    const blocked = await POST(makePostRequest(VALID_PAYLOAD, ip));
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.deepEqual(await blocked.json(), { error: 'rate_limited' });
    assert.equal(resendCalls, 5);
  });

  it('resets a client bucket once the rate-limit window expires', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    let resendCalls = 0;
    globalThis.fetch = async () => {
      resendCalls += 1;
      return new Response(JSON.stringify({ id: 'ok' }), { status: 200 });
    };

    let currentTime = 1_000_000;
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxBuckets: 10,
    });

    const first = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.10'), {
      rateLimiter: limiter,
      now: () => currentTime,
    });
    const second = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.10'), {
      rateLimiter: limiter,
      now: () => currentTime + 1_000,
    });
    const blocked = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.10'), {
      rateLimiter: limiter,
      now: () => currentTime + 2_000,
    });

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get('retry-after'), '58');
    assert.equal(resendCalls, 2);

    // Advance past window expiration
    currentTime += 60_000;
    const afterExpiry = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.10'), {
      rateLimiter: limiter,
      now: () => currentTime,
    });
    assert.equal(afterExpiry.status, 200);
    assert.equal(resendCalls, 3);
  });

  it('caps active buckets under saturation without evicting active clients and recovers after expiry', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    let resendCalls = 0;
    globalThis.fetch = async () => {
      resendCalls += 1;
      return new Response(JSON.stringify({ id: 'ok' }), { status: 200 });
    };

    let currentTime = 10_000;
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxBuckets: 3,
    });

    // Exhaust client A (takes slot 1)
    assert.equal(
      (await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.1'), {
        rateLimiter: limiter,
        now: () => currentTime,
      })).status,
      200,
    );
    assert.equal(
      (await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.1'), {
        rateLimiter: limiter,
        now: () => currentTime + 1_000,
      })).status,
      200,
    );

    // Fill remaining 2 slots with active clients B and C at later timestamps
    assert.equal(
      (await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.2'), {
        rateLimiter: limiter,
        now: () => currentTime + 10_000,
      })).status,
      200,
    );
    assert.equal(
      (await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.3'), {
        rateLimiter: limiter,
        now: () => currentTime + 20_000,
      })).status,
      200,
    );
    assert.equal(limiter.size(), 3);

    // Saturated: a new IP D is rejected with 429 and Retry-After without growing the map
    const saturated = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.4'), {
      rateLimiter: limiter,
      now: () => currentTime + 25_000,
    });
    assert.equal(saturated.status, 429);
    assert.deepEqual(await saturated.json(), { error: 'rate_limited' });
    assert.equal(saturated.headers.get('retry-after'), '35');
    assert.equal(limiter.size(), 3);

    // Active client A is still tracked and still rate-limited (was NOT evicted)
    const stillLimitedA = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.1'), {
      rateLimiter: limiter,
      now: () => currentTime + 26_000,
    });
    assert.equal(stillLimitedA.status, 429);
    assert.equal(stillLimitedA.headers.get('retry-after'), '34');

    // Active client B still has remaining quota in its active bucket
    const allowedB = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.2'), {
      rateLimiter: limiter,
      now: () => currentTime + 27_000,
    });
    assert.equal(allowedB.status, 200);
    assert.equal(limiter.size(), 3);

    // Once client A's bucket expires (at currentTime + 60_000), pruning frees a slot for D
    const admittedD = await handleContactPost(makePostRequest(VALID_PAYLOAD, '203.0.113.4'), {
      rateLimiter: limiter,
      now: () => currentTime + 60_000,
    });
    assert.equal(admittedD.status, 200);
    assert.equal(limiter.size(), 3);
    assert.equal(resendCalls, 6);
  });

  it('never exceeds RATE_LIMIT_MAX_BUCKETS under a flood of unique IPs', () => {
    const limiter = createRateLimiter();
    const baseNow = 500_000;

    for (let i = 0; i < RATE_LIMIT_MAX_BUCKETS + 150; i += 1) {
      const result = limiter.check(`192.0.2.${i}`, baseNow + i);
      if (i < RATE_LIMIT_MAX_BUCKETS) {
        assert.equal(result.allowed, true);
      } else {
        assert.equal(result.allowed, false);
        assert.equal(result.saturated, true);
        assert.ok(result.retryAfterSec >= 1);
      }
    }

    assert.equal(limiter.size(), RATE_LIMIT_MAX_BUCKETS);
  });

  it('uses trusted clientIp option over spoofed x-forwarded-for headers', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'ok' }), { status: 200 });

    const limiter = createRateLimiter({ maxRequests: 1, maxBuckets: 10 });
    const req1 = makePostRequest(VALID_PAYLOAD, '198.51.100.201');
    const req2 = makePostRequest(VALID_PAYLOAD, '198.51.100.202');

    const res1 = await handleContactPost(req1, {
      clientIp: '203.0.113.77',
      rateLimiter: limiter,
      now: () => 1_000,
    });
    const res2 = await handleContactPost(req2, {
      clientIp: '203.0.113.77',
      rateLimiter: limiter,
      now: () => 2_000,
    });

    assert.equal(res1.status, 200);
    assert.equal(res2.status, 429);
    assert.equal(limiter.size(), 1);
  });
});
