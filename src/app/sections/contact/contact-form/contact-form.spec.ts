import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTACT_API_URL } from '../../../core/config/contact-api.token';
import { LanguageService } from '../../../core/services/language.service';
import { PROFILE } from '../../../data/profile.data';
import { ContactForm } from './contact-form';

const EN_STRINGS: Record<string, string> = {
  'contact.form.errors.nameRequired': 'Enter your name.',
  'contact.form.errors.nameInvalid': 'Name must be a single line (max 100 chars).',
  'contact.form.errors.emailRequired': 'Enter your email address.',
  'contact.form.errors.emailInvalid': 'Enter a valid email address.',
  'contact.form.errors.subjectRequired': 'Enter a subject.',
  'contact.form.errors.subjectInvalid': 'Subject must be a single line (max 150 chars).',
  'contact.form.errors.messageRequired': 'Write a message.',
  'contact.form.errors.messageTooShort': 'Message is too short (at least 5 characters).',
  'contact.form.errors.messageTooLong': 'Message exceeds the 5000 character limit.',
  'contact.form.error.title': 'Could not send the message right now.',
  'contact.form.error.rateLimited': 'Too many messages sent recently.',
  'contact.form.sent.title': 'Message sent.',
};

function createMockLanguageService() {
  return {
    lang: () => 'en' as const,
    t: (key: string) => EN_STRINGS[key] ?? key,
    list: () => [],
  };
}

function setControlValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('ContactForm', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function setup(apiUrl?: string) {
    TestBed.configureTestingModule({
      imports: [ContactForm],
      providers: [
        { provide: LanguageService, useValue: createMockLanguageService() },
        ...(apiUrl ? [{ provide: CONTACT_API_URL, useValue: apiUrl }] : []),
      ],
    });
    const fixture = TestBed.createComponent(ContactForm);
    fixture.detectChanges();
    return fixture;
  }

  it('renders localized required errors with valid aria-describedby links on empty submit and clears them on fix', () => {
    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const form = root.querySelector('form')!;
    const nameInput = root.querySelector<HTMLInputElement>('#cf-name')!;
    const emailInput = root.querySelector<HTMLInputElement>('#cf-email')!;
    const subjectInput = root.querySelector<HTMLInputElement>('#cf-subject')!;
    const messageInput = root.querySelector<HTMLTextAreaElement>('#cf-message')!;

    // Before submit, message still references only the counter and no missing error IDs
    expect(messageInput.getAttribute('aria-describedby')).toBe('cf-message-counter');
    expect(root.querySelector('#cf-message-counter')).not.toBeNull();
    expect(nameInput.getAttribute('aria-describedby')).toBeNull();

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(nameInput);

    // Every required error is rendered and linked via aria-describedby to an existing element
    const fields: Array<[HTMLElement, string, string]> = [
      [nameInput, 'cf-name-error', 'Enter your name.'],
      [emailInput, 'cf-email-error', 'Enter your email address.'],
      [subjectInput, 'cf-subject-error', 'Enter a subject.'],
      [messageInput, 'cf-message-error', 'Write a message.'],
    ];

    for (const [input, errorId, expectedText] of fields) {
      expect(input.getAttribute('aria-invalid')).toBe('true');
      const describedBy = (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
      expect(describedBy).toContain(errorId);
      for (const id of describedBy) {
        expect(root.querySelector(`#${id}`), `missing #${id}`).not.toBeNull();
      }
      expect(root.querySelector(`#${errorId}`)?.textContent?.trim()).toBe(expectedText);
    }
    expect(messageInput.getAttribute('aria-describedby')).toBe('cf-message-error cf-message-counter');

    // Correcting fields clears the errors and updates aria-describedby cleanly
    setControlValue(nameInput, 'Ada Lovelace');
    setControlValue(emailInput, 'ada@example.com');
    setControlValue(subjectInput, 'Hello');
    setControlValue(messageInput, 'Hello Benjamin!');
    fixture.detectChanges();

    expect(nameInput.getAttribute('aria-invalid')).toBeNull();
    expect(nameInput.getAttribute('aria-describedby')).toBeNull();
    expect(root.querySelector('#cf-name-error')).toBeNull();

    expect(emailInput.getAttribute('aria-invalid')).toBeNull();
    expect(emailInput.getAttribute('aria-describedby')).toBeNull();
    expect(root.querySelector('#cf-email-error')).toBeNull();

    expect(subjectInput.getAttribute('aria-invalid')).toBeNull();
    expect(subjectInput.getAttribute('aria-describedby')).toBeNull();
    expect(root.querySelector('#cf-subject-error')).toBeNull();

    expect(messageInput.getAttribute('aria-invalid')).toBeNull();
    expect(messageInput.getAttribute('aria-describedby')).toBe('cf-message-counter');
    expect(root.querySelector('#cf-message-error')).toBeNull();
  });

  it('transitions to error state with usable mailto fallback on 502 even when emoji crosses the 1500-char boundary', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'server_error' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const form = root.querySelector('form')!;
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;

    setControlValue(root.querySelector<HTMLInputElement>('#cf-name')!, 'Ada');
    setControlValue(root.querySelector<HTMLInputElement>('#cf-email')!, 'ada@example.com');
    setControlValue(root.querySelector<HTMLInputElement>('#cf-subject')!, 'Emoji test');
    setControlValue(
      root.querySelector<HTMLTextAreaElement>('#cf-message')!,
      `${'a'.repeat(1499)}🚀 trailing text`,
    );
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(form.getAttribute('aria-busy')).toBeNull();
    expect(submitBtn.disabled).toBe(false);

    const errorPanel = root.querySelector('.terminal__status--error');
    expect(errorPanel).not.toBeNull();

    const fallbackLink = root.querySelector<HTMLAnchorElement>('.terminal__fallback-link');
    expect(fallbackLink).not.toBeNull();
    const href = fallbackLink!.getAttribute('href') ?? '';
    expect(href.startsWith(`mailto:${PROFILE.email}?`)).toBe(true);
    const body = new URLSearchParams(href.split('?')[1]).get('body') ?? '';
    expect(body).toContain(`${'a'.repeat(1499)}🚀…`);
    expect(body).not.toContain('trailing text');
  });

  it('uses configured CONTACT_API_URL and rejects 200 HTML rewrite responses as errors instead of false successes', async () => {
    const customUrl = 'https://abc123.execute-api.us-east-1.amazonaws.com/api/contact';
    const fetchMock = vi.fn(async () =>
      new Response('<!doctype html><html><body>SPA fallback</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );
    globalThis.fetch = fetchMock;

    const fixture = setup(customUrl);
    const root = fixture.nativeElement as HTMLElement;
    const form = root.querySelector('form')!;

    setControlValue(root.querySelector<HTMLInputElement>('#cf-name')!, 'Ada');
    setControlValue(root.querySelector<HTMLInputElement>('#cf-email')!, 'ada@example.com');
    setControlValue(root.querySelector<HTMLInputElement>('#cf-subject')!, 'Hello');
    setControlValue(root.querySelector<HTMLTextAreaElement>('#cf-message')!, 'Valid message body.');
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fetchMock).toHaveBeenCalledWith(customUrl, expect.objectContaining({ method: 'POST' }));
    expect(root.querySelector('.terminal__status--sent')).toBeNull();
    expect(root.querySelector('.terminal__status--error')).not.toBeNull();
  });

  it('accepts success only when backend returns HTTP 200 with JSON { ok: true }', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const form = root.querySelector('form')!;

    setControlValue(root.querySelector<HTMLInputElement>('#cf-name')!, 'Ada');
    setControlValue(root.querySelector<HTMLInputElement>('#cf-email')!, 'ada@example.com');
    setControlValue(root.querySelector<HTMLInputElement>('#cf-subject')!, 'Hello');
    setControlValue(root.querySelector<HTMLTextAreaElement>('#cf-message')!, 'Valid message body.');
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('.terminal__status--sent')).not.toBeNull();
    expect(root.querySelector('.terminal__status--error')).toBeNull();
  });
});
