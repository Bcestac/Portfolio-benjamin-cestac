import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

export const DEFAULT_CONTACT_API_URL = '/api/contact';
export const CONTACT_API_META_NAME = 'portfolio-contact-api-url';

export function resolveContactApiUrl(doc: Document | null | undefined): string {
  const raw = doc
    ?.querySelector(`meta[name="${CONTACT_API_META_NAME}"]`)
    ?.getAttribute('content')
    ?.trim();

  if (!raw) {
    return DEFAULT_CONTACT_API_URL;
  }

  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }

  try {
    const parsed = new URL(raw);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '[::1]');

    if ((parsed.protocol === 'https:' || isLocalHttp) && !parsed.username && !parsed.password) {
      return parsed.toString();
    }
  } catch {
    /* ignore malformed URL and use default */
  }

  return DEFAULT_CONTACT_API_URL;
}

export const CONTACT_API_URL = new InjectionToken<string>('CONTACT_API_URL', {
  providedIn: 'root',
  factory: () => resolveContactApiUrl(inject(DOCUMENT)),
});
