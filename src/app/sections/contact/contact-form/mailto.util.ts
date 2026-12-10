export interface ContactDraft {
  readonly name: string;
  readonly email: string;
  readonly subject: string;
  readonly message: string;
}

export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const SUBJECT_MAX_LENGTH = 150;
export const MESSAGE_MIN_LENGTH = 5;
export const MESSAGE_MAX_LENGTH = 5000;
const MAILTO_MESSAGE_FALLBACK_MAX = 1500;

const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;
const LINE_BREAK_PATTERN = /[\r\n]/;

/**
 * Derives a terminal-style handle from a display name, e.g.
 * "Benjamín Cestac" -> "contact@benjamin.cestac".
 */
export function deriveTerminalHandle(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');

  return `contact@${slug || 'portfolio'}`;
}

export function hasLineBreak(value: string): boolean {
  return LINE_BREAK_PATTERN.test(value);
}

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.length <= EMAIL_MAX_LENGTH &&
    !hasLineBreak(trimmed) &&
    EMAIL_PATTERN.test(trimmed)
  );
}

/**
 * Replaces lone UTF-16 surrogates with U+FFFD so `encodeURIComponent` never throws URIError.
 */
function sanitizeLoneSurrogates(value: string): string {
  let result = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        result += value[i] + value[i + 1];
        i += 1;
      } else {
        result += '\uFFFD';
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      result += '\uFFFD';
    } else {
      result += value[i];
    }
  }
  return result;
}

/**
 * Truncates text by Unicode code points so UTF-16 surrogate pairs (e.g. emojis) are never split.
 */
export function truncateByCodePoints(value: string, maxCodePoints: number): string {
  const codePoints = Array.from(value);
  if (codePoints.length <= maxCodePoints) {
    return value;
  }
  return `${codePoints.slice(0, maxCodePoints).join('').trimEnd()}…`;
}

/**
 * Builds an RFC 6068 mailto URI with CRLF (`%0D%0A`) line breaks
 * as a Plan B fallback when the API is unavailable.
 */
export function buildMailtoHref(recipient: string, draft: ContactDraft): string {
  const name = sanitizeLoneSurrogates(draft.name.trim().replace(/[\r\n]+/g, ' '));
  const email = sanitizeLoneSurrogates(draft.email.trim().replace(/[\r\n]+/g, ''));
  const subject = sanitizeLoneSurrogates(draft.subject.trim().replace(/[\r\n]+/g, ' '));
  const rawMessage = sanitizeLoneSurrogates(draft.message.trim());
  const clipped = truncateByCodePoints(rawMessage, MAILTO_MESSAGE_FALLBACK_MAX);
  const message = clipped.replace(/\r\n|\r|\n/g, '\r\n');
  const body = `${message}\r\n\r\n— ${name} <${email}>`;

  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
