import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  injectContactApiMeta,
  validatePublicContactUrl,
} from '../../scripts/inject-public-config.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('scripts/inject-public-config', () => {
  it('accepts empty values (defaults to /api/contact), root-relative paths, and https URLs', () => {
    assert.equal(validatePublicContactUrl(undefined), null);
    assert.equal(validatePublicContactUrl('   '), null);
    assert.equal(validatePublicContactUrl('/api/contact'), '/api/contact');
    assert.equal(
      validatePublicContactUrl('https://abc123.execute-api.us-east-1.amazonaws.com/api/contact'),
      'https://abc123.execute-api.us-east-1.amazonaws.com/api/contact',
    );
    assert.equal(
      validatePublicContactUrl('http://127.0.0.1:3001/api/contact'),
      'http://127.0.0.1:3001/api/contact',
    );
  });

  it('rejects insecure, protocol-relative, credentialed, or malformed URLs', () => {
    for (const invalid of [
      '//evil.example/api/contact',
      'http://example.com/api/contact',
      'https://user:pass@example.com/api/contact',
      'javascript:alert(1)',
      'not a url',
    ]) {
      assert.throws(() => validatePublicContactUrl(invalid), { name: 'Error' });
    }
  });

  it('injects and replaces the meta tag cleanly without touching unrelated HTML', () => {
    const baseHtml = '<!doctype html><html><head>\n  <title>Test</title>\n</head><body></body></html>';
    assert.equal(injectContactApiMeta(baseHtml, null), baseHtml);

    const injected = injectContactApiMeta(
      baseHtml,
      'https://abc.execute-api.us-east-1.amazonaws.com/api/contact',
    );
    assert.match(
      injected,
      /<meta name="portfolio-contact-api-url" content="https:\/\/abc\.execute-api\.us-east-1\.amazonaws\.com\/api\/contact">\n<\/head>/,
    );

    const stripped = injectContactApiMeta(injected, null);
    assert.ok(!stripped.includes('portfolio-contact-api-url'));
  });

  it('verifies amplify.yml declares reproducible build commands and output directory', () => {
    const amplifyYml = readFileSync(path.join(rootDir, 'amplify.yml'), 'utf8');
    assert.match(amplifyYml, /npm ci --legacy-peer-deps/);
    assert.match(amplifyYml, /npm run build/);
    assert.match(amplifyYml, /baseDirectory:\s*dist\/portfolio\/browser/);
    assert.match(amplifyYml, /22/);
  });
});
