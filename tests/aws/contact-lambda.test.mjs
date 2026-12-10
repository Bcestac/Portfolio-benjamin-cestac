import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRateLimiter } from '../../api/contact.ts';
import { createContactLambdaHandler } from '../../aws/contact-lambda.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);

const originalFetch = globalThis.fetch;
const originalKey = process.env.RESEND_API_KEY;
const originalFrom = process.env.CONTACT_FROM;
const originalTo = process.env.CONTACT_TO;

const VALID_PAYLOAD = {
  name: 'Benjamín Cestac',
  email: 'ada@example.com',
  subject: 'Hello from Amplify 🚀',
  message: 'Testing AWS HTTP API v2 Lambda adapter with UTF-8.',
  website: '',
};

function makeHttpV2Event({
  method = 'POST',
  body = JSON.stringify(VALID_PAYLOAD),
  isBase64Encoded = false,
  sourceIp = '203.0.113.50',
  headers = { 'content-type': 'application/json' },
  rawPath = '/api/contact',
} = {}) {
  return {
    version: '2.0',
    rawPath,
    rawQueryString: '',
    headers,
    body,
    isBase64Encoded,
    requestContext: {
      domainName: 'abc123.execute-api.us-east-1.amazonaws.com',
      http: {
        method,
        path: rawPath,
        sourceIp,
      },
    },
  };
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

describe('aws/contact-lambda', () => {
  it('handles HTTP API v2 POST events, delegates to api/contact.ts, and preserves JSON contract', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    process.env.CONTACT_FROM = 'Portfolio <contact@example.com>';
    process.env.CONTACT_TO = 'owner@example.com';

    let capturedBody = null;
    globalThis.fetch = async (_url, init) => {
      capturedBody = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ id: 'msg_lambda_1' }), { status: 200 });
    };

    const handler = createContactLambdaHandler({
      rateLimiter: createRateLimiter({ maxRequests: 5, maxBuckets: 10 }),
    });

    const result = await handler(makeHttpV2Event());

    assert.equal(result.statusCode, 200);
    assert.equal(result.isBase64Encoded, false);
    assert.equal(result.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(result.headers['cache-control'], 'no-store');
    assert.deepEqual(JSON.parse(result.body), { ok: true });
    assert.equal(capturedBody.from, 'Portfolio <contact@example.com>');
    assert.deepEqual(capturedBody.to, ['owner@example.com']);
    assert.equal(capturedBody.reply_to, 'ada@example.com');
  });

  it('decodes base64-encoded UTF-8 request bodies accurately', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';

    let capturedBody = null;
    globalThis.fetch = async (_url, init) => {
      capturedBody = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ id: 'msg_b64' }), { status: 200 });
    };

    const handler = createContactLambdaHandler({
      rateLimiter: createRateLimiter({ maxRequests: 5, maxBuckets: 10 }),
    });

    const encodedBody = Buffer.from(JSON.stringify(VALID_PAYLOAD), 'utf8').toString('base64');
    const result = await handler(
      makeHttpV2Event({
        body: encodedBody,
        isBase64Encoded: true,
      }),
    );

    assert.equal(result.statusCode, 200);
    assert.deepEqual(JSON.parse(result.body), { ok: true });
    assert.equal(capturedBody.subject, '[Portfolio] Hello from Amplify 🚀');
    assert.ok(capturedBody.text.includes('Benjamín Cestac'));
  });

  it('uses trusted requestContext.http.sourceIp instead of spoofable x-forwarded-for', async () => {
    process.env.RESEND_API_KEY = 'test_placeholder_key';
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'ok' }), { status: 200 });

    const limiter = createRateLimiter({ maxRequests: 1, maxBuckets: 10, windowMs: 60_000 });
    let now = 5_000;
    const handler = createContactLambdaHandler({
      rateLimiter: limiter,
      now: () => now,
    });

    const first = await handler(
      makeHttpV2Event({
        sourceIp: '198.51.100.99',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '192.0.2.1',
        },
      }),
    );

    now += 1_000;
    const second = await handler(
      makeHttpV2Event({
        sourceIp: '198.51.100.99',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '192.0.2.2',
        },
      }),
    );

    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 429);
    assert.equal(second.headers['retry-after'], '59');
    assert.deepEqual(JSON.parse(second.body), { error: 'rate_limited' });
    assert.equal(limiter.size(), 1);
  });

  it('returns 405 Method Not Allowed for non-POST methods and empty body for HEAD', async () => {
    const handler = createContactLambdaHandler();

    const getRes = await handler(makeHttpV2Event({ method: 'GET', body: null }));
    assert.equal(getRes.statusCode, 405);
    assert.equal(getRes.headers['allow'], 'POST');
    assert.deepEqual(JSON.parse(getRes.body), { error: 'method_not_allowed' });

    const headRes = await handler(makeHttpV2Event({ method: 'HEAD', body: null }));
    assert.equal(headRes.statusCode, 405);
    assert.equal(headRes.headers['allow'], 'POST');
    assert.equal(headRes.body, '');
  });

  it('rejects oversized payloads with 413 payload_too_large', async () => {
    const handler = createContactLambdaHandler();
    const result = await handler(
      makeHttpV2Event({
        body: 'x'.repeat(64 * 1024 + 1),
      }),
    );

    assert.equal(result.statusCode, 413);
    assert.deepEqual(JSON.parse(result.body), { error: 'payload_too_large' });
  });

  it('validates SAM template configuration, direct esbuild dependency, and deployable Lambda artifact locally', async () => {
    const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    assert.ok(
      typeof pkg.devDependencies?.esbuild === 'string' && pkg.devDependencies.esbuild.length > 0,
      'esbuild must be declared as a direct devDependency for build:aws',
    );

    const templatePath = path.join(rootDir, 'aws', 'template.yaml');
    const template = readFileSync(templatePath, 'utf8');

    assert.match(template, /AWSTemplateFormatVersion:\s*['"]2010-09-09['"]/);
    assert.match(template, /Transform:\s*AWS::Serverless-2016-10-31/);
    assert.match(template, /Type:\s*AWS::Serverless::HttpApi/);
    assert.match(template, /CorsConfiguration:/);
    assert.match(template, /AllowOrigins:\s*!Ref AllowedOrigins/);
    assert.match(template, /DefaultRouteSettings:/);
    assert.match(template, /ThrottlingRateLimit:\s*!Ref ThrottlingRateLimit/);
    assert.match(template, /ThrottlingBurstLimit:\s*!Ref ThrottlingBurstLimit/);
    assert.match(template, /Type:\s*AWS::Serverless::Function/);
    assert.match(template, /CodeUri:\s*\.\.\/dist\/aws-lambda/);
    assert.match(template, /Runtime:\s*nodejs22\.x/);
    assert.match(template, /Handler:\s*contact-lambda\.handler/);
    assert.ok(
      !/BuildMethod:\s*esbuild/.test(template),
      'SAM template should deploy the single prebuilt dist/aws-lambda artifact instead of running a second npm/esbuild path',
    );
    assert.match(template, /Path:\s*\/api\/contact/);
    assert.match(template, /Method:\s*POST/);
    assert.match(
      template,
      /RESEND_API_KEY:\s*!Sub\s*['"]\{\{resolve:secretsmanager:\$\{ResendSecretId\}:SecretString:\$\{ResendSecretJsonKey\}\}\}['"]/,
    );
    assert.match(template, /ContactApiUrl:/);
    assert.ok(!/re_[A-Za-z0-9]{10,}/.test(template), 'Template must never contain real Resend keys');

    // Bundle Lambda locally with esbuild into dist/aws-lambda (matching CodeUri) and invoke it
    execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'build-aws-lambda.mjs')], {
      cwd: rootDir,
      stdio: 'pipe',
    });

    const bundlePath = path.resolve(path.dirname(templatePath), '../dist/aws-lambda', 'contact-lambda.js');
    delete require.cache[bundlePath];
    const bundled = require(bundlePath);
    assert.equal(typeof bundled.handler, 'function');

    process.env.RESEND_API_KEY = 'test_placeholder_key';
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'msg_bundle' }), { status: 200 });

    const bundleResult = await bundled.handler(
      makeHttpV2Event({
        sourceIp: '203.0.113.200',
      }),
    );
    assert.equal(bundleResult.statusCode, 200);
    assert.deepEqual(JSON.parse(bundleResult.body), { ok: true });
  });
});
