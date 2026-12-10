import { describe, expect, it } from 'vitest';
import {
  CONTACT_API_META_NAME,
  DEFAULT_CONTACT_API_URL,
  resolveContactApiUrl,
} from './contact-api.token';

function docWithMeta(content: string | null): Document {
  const doc = document.implementation.createHTMLDocument('test');
  if (content !== null) {
    const meta = doc.createElement('meta');
    meta.setAttribute('name', CONTACT_API_META_NAME);
    meta.setAttribute('content', content);
    doc.head.appendChild(meta);
  }
  return doc;
}

describe('contact-api.token', () => {
  it('defaults to /api/contact when meta tag is absent or empty', () => {
    expect(resolveContactApiUrl(docWithMeta(null))).toBe(DEFAULT_CONTACT_API_URL);
    expect(resolveContactApiUrl(docWithMeta('   '))).toBe(DEFAULT_CONTACT_API_URL);
  });

  it('accepts configured https URLs and root-relative paths', () => {
    const httpsUrl = 'https://abc123.execute-api.us-east-1.amazonaws.com/api/contact';
    expect(resolveContactApiUrl(docWithMeta(httpsUrl))).toBe(httpsUrl);
    expect(resolveContactApiUrl(docWithMeta('/custom/contact'))).toBe('/custom/contact');
  });

  it('falls back to /api/contact for invalid, insecure, or credentialed URLs', () => {
    expect(resolveContactApiUrl(docWithMeta('http://insecure.example/api/contact'))).toBe(
      DEFAULT_CONTACT_API_URL,
    );
    expect(resolveContactApiUrl(docWithMeta('//protocol-relative.example/api/contact'))).toBe(
      DEFAULT_CONTACT_API_URL,
    );
    expect(resolveContactApiUrl(docWithMeta('https://user:pass@example.com/api/contact'))).toBe(
      DEFAULT_CONTACT_API_URL,
    );
    expect(resolveContactApiUrl(docWithMeta('javascript:alert(1)'))).toBe(DEFAULT_CONTACT_API_URL);
  });
});
