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
 * Builds an RFC 6068 mailto URI with CRLF (`%0D%0A`) line breaks
 * as a Plan B fallback when the API is unavailable.
 */
export function buildMailtoHref(recipient: string, draft: ContactDraft): string {
  const name = draft.name.trim().replace(/[\r\n]+/g, ' ');
  const email = draft.email.trim().replace(/[\r\n]+/g, '');
  const subject = draft.subject.trim().replace(/[\r\n]+/g, ' ');
  const rawMessage = draft.message.trim();
  const clipped =
    rawMessage.length > MAILTO_MESSAGE_FALLBACK_MAX
      ? `${rawMessage.slice(0, MAILTO_MESSAGE_FALLBACK_MAX).trimEnd()}…`
      : rawMessage;
  const message = clipped.replace(/\r\n|\r|\n/g, '\r\n');
  const body = `${message}\r\n\r\n— ${name} <${email}>`;

  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
