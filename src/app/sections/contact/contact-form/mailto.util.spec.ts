import { describe, expect, it } from 'vitest';
import {
  buildMailtoHref,
  deriveTerminalHandle,
  hasLineBreak,
  isValidEmail,
} from './mailto.util';

describe('mailto.util', () => {
  it('derives an ASCII lowercase handle from PROFILE.name', () => {
    expect(deriveTerminalHandle('Benjamín Cestac')).toBe('contact@benjamin.cestac');
    expect(deriveTerminalHandle('  Ana   María-López  ')).toBe('contact@ana.maria.lopez');
    expect(deriveTerminalHandle('')).toBe('contact@portfolio');
  });

  it('detects line breaks for header injection prevention', () => {
    expect(hasLineBreak('Hello world')).toBe(false);
    expect(hasLineBreak('Line 1\nLine 2')).toBe(true);
    expect(hasLineBreak('Line 1\rLine 2')).toBe(true);
  });

  it('validates email addresses pragmatically', () => {
    expect(isValidEmail('ada@example.com')).toBe(true);
    expect(isValidEmail(' first.last+tag@sub.domain.ar ')).toBe(true);
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('a@b.c')).toBe(false);
    expect(isValidEmail('a b@example.com')).toBe(false);
    expect(isValidEmail('ada@example.com\nBcc:evil@example.com')).toBe(false);
    for (const bad of ['ada@@example.com', 'ada@example', 'ada@example..com', '.ada@example.com', 'ada.@example.com', 'ada..x@example.com', 'ada@-example.com', 'ada@example-.com', 'ada@example.c0m', 'ada@exa_mple.com', 'ada@example.com,other@example.com']) {
      expect(isValidEmail(bad), bad).toBe(false);
    }
  });

  it('encodes recipient, subject, body, and CRLF line breaks in fallback mailto URI', () => {
    const href = buildMailtoHref('bcestac12@gmail.com', {
      name: '  Ada Lovelace ',
      email: ' ada@example.com ',
      subject: 'Hello & café? 100%',
      message: 'Line 1\nLine 2\r\nLine 3',
    });

    expect(href).toBe(
      'mailto:bcestac12@gmail.com' +
        '?subject=Hello%20%26%20caf%C3%A9%3F%20100%25' +
        '&body=Line%201%0D%0ALine%202%0D%0ALine%203%0D%0A%0D%0A%E2%80%94%20Ada%20Lovelace%20%3Cada%40example.com%3E',
    );
  });

  it('truncates by code points without splitting UTF-16 surrogate pairs at the 1500 boundary', () => {
    const emoji = '🚀';
    const message = `${'a'.repeat(1499)}${emoji} remaining trailing text`;

    const href = buildMailtoHref('bcestac12@gmail.com', {
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'Emoji boundary',
      message,
    });

    const params = new URLSearchParams(href.split('?')[1]);
    const decodedBody = params.get('body') ?? '';

    expect(href.startsWith('mailto:bcestac12@gmail.com?')).toBe(true);
    expect(decodedBody.startsWith(`${'a'.repeat(1499)}${emoji}…\r\n\r\n— Ada <ada@example.com>`)).toBe(
      true,
    );
    expect(decodedBody).not.toContain('remaining trailing text');
  });

  it('preserves exact 1500-code-point messages with surrogate pairs and handles lone surrogates safely', () => {
    const exactMessage = `${'a'.repeat(1499)}🚀`;
    const exactHref = buildMailtoHref('bcestac12@gmail.com', {
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'Exact',
      message: exactMessage,
    });
    const exactBody = new URLSearchParams(exactHref.split('?')[1]).get('body') ?? '';
    expect(exactBody.startsWith(`${exactMessage}\r\n\r\n`)).toBe(true);
    expect(exactBody).not.toContain('…');

    const malformedHref = buildMailtoHref('bcestac12@gmail.com', {
      name: 'Ada\uD83D',
      email: 'ada@example.com',
      subject: 'Bad\uDC00Subject',
      message: 'Hello \uD83D world',
    });
    expect(malformedHref.startsWith('mailto:bcestac12@gmail.com?')).toBe(true);
    expect(new URLSearchParams(malformedHref.split('?')[1]).get('body')).toContain('Hello \uFFFD world');
  });
});
