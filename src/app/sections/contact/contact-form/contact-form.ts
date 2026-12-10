import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  AlertTriangle,
  Check,
  Copy,
  LoaderCircle,
  LucideAngularModule,
  Mail,
} from 'lucide-angular';
import { CONTACT_API_URL } from '../../../core/config/contact-api.token';
import { LanguageService } from '../../../core/services/language.service';
import { PROFILE } from '../../../data/profile.data';
import {
  ContactDraft,
  EMAIL_MAX_LENGTH,
  MESSAGE_MAX_LENGTH,
  MESSAGE_MIN_LENGTH,
  NAME_MAX_LENGTH,
  SUBJECT_MAX_LENGTH,
  buildMailtoHref,
  deriveTerminalHandle,
  hasLineBreak,
  isValidEmail,
} from './mailto.util';

type FieldKey = 'name' | 'email' | 'subject' | 'message';
type SubmitStatus = 'idle' | 'sending' | 'sent' | 'error';

@Component({
  selector: 'app-contact-form',
  imports: [LucideAngularModule],
  templateUrl: './contact-form.html',
  styleUrl: './contact-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactForm {
  protected readonly i18n = inject(LanguageService);
  private readonly contactApiUrl = inject(CONTACT_API_URL);

  protected readonly icons = {
    AlertTriangle,
    Check,
    Copy,
    LoaderCircle,
    Mail,
  };
  protected readonly profile = PROFILE;
  protected readonly handle = deriveTerminalHandle(PROFILE.name);
  protected readonly limits = {
    name: NAME_MAX_LENGTH,
    email: EMAIL_MAX_LENGTH,
    subject: SUBJECT_MAX_LENGTH,
    messageMin: MESSAGE_MIN_LENGTH,
    message: MESSAGE_MAX_LENGTH,
  } as const;

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');
  private readonly subjectInput = viewChild<ElementRef<HTMLInputElement>>('subjectInput');
  private readonly messageInput = viewChild<ElementRef<HTMLTextAreaElement>>('messageInput');

  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly subject = signal('');
  protected readonly message = signal('');
  protected readonly website = signal('');

  protected readonly touched = signal<Record<FieldKey, boolean>>({
    name: false,
    email: false,
    subject: false,
    message: false,
  });
  protected readonly submitted = signal(false);
  protected readonly status = signal<SubmitStatus>('idle');
  protected readonly errorKey = signal<string>('contact.form.error.title');
  protected readonly fallbackMailtoHref = signal<string | null>(null);
  protected readonly emailCopied = signal(false);

  protected readonly isSending = computed(() => this.status() === 'sending');

  protected readonly nameErrorKey = computed<string | null>(() => {
    const value = this.name().trim();
    if (!value) return 'contact.form.errors.nameRequired';
    if (value.length > NAME_MAX_LENGTH || hasLineBreak(value)) {
      return 'contact.form.errors.nameInvalid';
    }
    return null;
  });

  protected readonly emailErrorKey = computed<string | null>(() => {
    const value = this.email().trim();
    if (!value) return 'contact.form.errors.emailRequired';
    if (!isValidEmail(value)) return 'contact.form.errors.emailInvalid';
    return null;
  });

  protected readonly subjectErrorKey = computed<string | null>(() => {
    const value = this.subject().trim();
    if (!value) return 'contact.form.errors.subjectRequired';
    if (value.length > SUBJECT_MAX_LENGTH || hasLineBreak(value)) {
      return 'contact.form.errors.subjectInvalid';
    }
    return null;
  });

  protected readonly messageErrorKey = computed<string | null>(() => {
    const trimmed = this.message().trim();
    if (!trimmed) return 'contact.form.errors.messageRequired';
    if (trimmed.length < MESSAGE_MIN_LENGTH) return 'contact.form.errors.messageTooShort';
    if (trimmed.length > MESSAGE_MAX_LENGTH) return 'contact.form.errors.messageTooLong';
    return null;
  });

  protected readonly isValid = computed(
    () =>
      !this.nameErrorKey() &&
      !this.emailErrorKey() &&
      !this.subjectErrorKey() &&
      !this.messageErrorKey(),
  );

  protected readonly messageLength = computed(() => this.message().length);
  protected readonly nearMessageLimit = computed(
    () => this.messageLength() >= Math.floor(MESSAGE_MAX_LENGTH * 0.9),
  );

  protected readonly showNameError = computed(
    () => (this.submitted() || this.touched().name) && !!this.nameErrorKey(),
  );
  protected readonly showEmailError = computed(
    () => (this.submitted() || this.touched().email) && !!this.emailErrorKey(),
  );
  protected readonly showSubjectError = computed(
    () => (this.submitted() || this.touched().subject) && !!this.subjectErrorKey(),
  );
  protected readonly showMessageError = computed(
    () => (this.submitted() || this.touched().message) && !!this.messageErrorKey(),
  );

  protected readonly displayedNameError = computed<string | null>(() =>
    this.showNameError() ? this.nameErrorKey() : null,
  );
  protected readonly displayedEmailError = computed<string | null>(() =>
    this.showEmailError() ? this.emailErrorKey() : null,
  );
  protected readonly displayedSubjectError = computed<string | null>(() =>
    this.showSubjectError() ? this.subjectErrorKey() : null,
  );
  protected readonly displayedMessageError = computed<string | null>(() =>
    this.showMessageError() ? this.messageErrorKey() : null,
  );

  protected onInput(field: FieldKey, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    switch (field) {
      case 'name':
        this.name.set(value);
        break;
      case 'email':
        this.email.set(value);
        break;
      case 'subject':
        this.subject.set(value);
        break;
      case 'message':
        this.message.set(value);
        break;
    }

    if (this.status() === 'sent' || this.status() === 'error') {
      this.status.set('idle');
      this.fallbackMailtoHref.set(null);
    }
  }

  protected onWebsiteInput(event: Event): void {
    this.website.set((event.target as HTMLInputElement).value);
  }

  protected markTouched(field: FieldKey): void {
    if (this.touched()[field]) return;
    this.touched.update((state) => ({ ...state, [field]: true }));
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.isSending()) return;

    this.submitted.set(true);

    if (!this.isValid()) {
      this.focusFirstInvalid();
      return;
    }

    const draft = {
      name: this.name().trim(),
      email: this.email().trim(),
      subject: this.subject().trim(),
      message: this.message().trim(),
    };

    this.status.set('sending');
    this.fallbackMailtoHref.set(null);

    try {
      const response = await fetch(this.contactApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...draft,
          website: this.website(),
        }),
      });

      const contentType = response.headers.get('content-type') ?? '';
      let parsedBody: { ok?: unknown; error?: unknown } | null = null;
      if (contentType.toLowerCase().includes('application/json')) {
        try {
          const parsed: unknown = await response.json();
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            parsedBody = parsed as { ok?: unknown; error?: unknown };
          }
        } catch {
          parsedBody = null;
        }
      }

      // Only accept success when the expected JSON contract `{ ok: true }` is returned.
      // This prevents false positives if an SPA rewrite rule serves index.html with 200 OK.
      if (response.ok && parsedBody?.ok === true) {
        this.resetForm();
        this.status.set('sent');
        return;
      }

      const code = typeof parsedBody?.error === 'string' ? parsedBody.error : undefined;
      this.enterErrorState(this.mapServerErrorToKey(response.status, code), draft);
    } catch {
      this.enterErrorState('contact.form.error.title', draft);
    }
  }

  private enterErrorState(errorKey: string, draft: ContactDraft): void {
    this.errorKey.set(errorKey);
    this.fallbackMailtoHref.set(this.buildSafeFallbackMailto(draft));
    this.status.set('error');
  }

  private buildSafeFallbackMailto(draft: ContactDraft): string {
    try {
      return buildMailtoHref(PROFILE.email, draft);
    } catch {
      return `mailto:${PROFILE.email}`;
    }
  }

  protected async copyFallbackEmail(): Promise<void> {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      this.emailCopied.set(true);
      setTimeout(() => this.emailCopied.set(false), 2000);
    } catch {
      /* clipboard unavailable: the mailto link still works */
    }
  }

  private resetForm(): void {
    this.name.set('');
    this.email.set('');
    this.subject.set('');
    this.message.set('');
    this.website.set('');
    this.submitted.set(false);
    this.touched.set({
      name: false,
      email: false,
      subject: false,
      message: false,
    });
  }

  private mapServerErrorToKey(statusCode: number, code?: string): string {
    if (statusCode === 429 || code === 'rate_limited') {
      return 'contact.form.error.rateLimited';
    }
    switch (code) {
      case 'invalid_name':
        return 'contact.form.errors.nameInvalid';
      case 'invalid_email':
        return 'contact.form.errors.emailInvalid';
      case 'invalid_subject':
        return 'contact.form.errors.subjectInvalid';
      case 'message_too_short':
        return 'contact.form.errors.messageTooShort';
      case 'message_too_long':
        return 'contact.form.errors.messageTooLong';
      default:
        return 'contact.form.error.title';
    }
  }

  private focusFirstInvalid(): void {
    if (this.nameErrorKey()) {
      this.nameInput()?.nativeElement.focus();
      return;
    }
    if (this.emailErrorKey()) {
      this.emailInput()?.nativeElement.focus();
      return;
    }
    if (this.subjectErrorKey()) {
      this.subjectInput()?.nativeElement.focus();
      return;
    }
    if (this.messageErrorKey()) {
      this.messageInput()?.nativeElement.focus();
    }
  }
}
