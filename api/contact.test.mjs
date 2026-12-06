import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { DELETE, GET, POST, escapeHtml } from './contact.ts';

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

  it('rate-limits repeated requests from the same IP with 429', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'ok' }), { status: 200 });

    const ip = nextIp();
    const validBody = {
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'Rate test',
      message: 'Testing best-effort rate limit.',
      website: '',
    };

    for (let i = 0; i < 5; i += 1) {
      const res = await POST(makePostRequest(validBody, ip));
      assert.equal(res.status, 200);
    }

    const blocked = await POST(makePostRequest(validBody, ip));
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.deepEqual(await blocked.json(), { error: 'rate_limited' });
  });
});
