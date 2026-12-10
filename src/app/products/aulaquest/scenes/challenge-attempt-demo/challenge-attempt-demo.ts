import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { startWith } from 'rxjs';
import { LanguageService } from '../../../../core/services/language.service';
import { WORKSPACE_FILES } from '../../mock/challenge-attempt.mock';
import { AqFrame } from '../../ui/aq-frame/aq-frame';

/**
 * Stage 1: the solution workspace of a practical challenge. Files, an editor, save / restore /
 * discard, and a confirmed, final submission after which the workspace turns read-only.
 */
@Component({
  selector: 'app-challenge-attempt-demo',
  imports: [AqFrame, ReactiveFormsModule],
  templateUrl: './challenge-attempt-demo.html',
  styleUrl: './challenge-attempt-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeAttemptDemo {
  private readonly document = inject(DOCUMENT);
  protected readonly i18n = inject(LanguageService);
  protected readonly files = WORKSPACE_FILES;

  private readonly submitBtn = viewChild<ElementRef<HTMLButtonElement>>('submitBtn');
  private readonly reopenBtn = viewChild<ElementRef<HTMLButtonElement>>('reopenBtn');
  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly cancelBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelBtn');

  private returnFocusEl: HTMLElement | null = null;
  private readonly pendingFocusTarget = signal<'cancel' | 'trigger' | 'reopen' | null>(null);

  protected readonly form = new FormRecord<FormControl<string>>(
    Object.fromEntries(WORKSPACE_FILES.map((f) => [f.id, new FormControl(f.original, { nonNullable: true })])),
  );
  protected readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { initialValue: this.form.getRawValue() });
  protected readonly saved = signal<Record<string, string>>(Object.fromEntries(WORKSPACE_FILES.map((f) => [f.id, f.original])));

  protected readonly current = signal(WORKSPACE_FILES[0].id);
  protected readonly confirming = signal(false);
  protected readonly submitted = signal(false);
  protected readonly justSaved = signal(false);

  protected readonly dirty = computed(() => WORKSPACE_FILES.some((f) => this.value()[f.id] !== this.saved()[f.id]));
  protected readonly changed = computed(() => WORKSPACE_FILES.some((f) => this.value()[f.id] !== f.original));
  protected readonly lines = computed(() => (this.value()[this.current()] ?? '').split('\n').length);
  protected readonly status = computed(() =>
    this.submitted() ? 'readOnly' : this.dirty() ? 'unsaved' : 'saved',
  );

  constructor() {
    afterRenderEffect(() => {
      const target = this.pendingFocusTarget();
      if (!target) return;

      if (target === 'cancel') {
        const dialog = this.confirmDialog()?.nativeElement;
        const cancel = this.cancelBtn()?.nativeElement;
        if (this.confirming() && dialog && cancel) {
          if (!dialog.open) {
            if (typeof dialog.showModal === 'function') {
              dialog.showModal();
            } else {
              dialog.setAttribute('open', '');
            }
          }
          cancel.focus();
          this.pendingFocusTarget.set(null);
        }
        return;
      }

      if (target === 'trigger' && !this.confirming()) {
        const trigger =
          this.returnFocusEl && this.returnFocusEl.isConnected
            ? this.returnFocusEl
            : this.submitBtn()?.nativeElement;
        if (trigger) {
          trigger.focus();
        }
        this.returnFocusEl = null;
        this.pendingFocusTarget.set(null);
        return;
      }

      if (target === 'reopen' && !this.confirming()) {
        const reopen = this.reopenBtn()?.nativeElement;
        if (reopen) {
          reopen.focus();
          this.returnFocusEl = null;
          this.pendingFocusTarget.set(null);
        }
      }
    });
  }

  protected select(id: string): void {
    this.current.set(id);
  }

  @HostListener('keydown.control.s', ['$event'])
  protected onSaveKey(event: Event): void {
    if (this.confirming()) return;
    event.preventDefault();
    this.save();
  }

  @HostListener('document:keydown.escape', ['$event'])
  protected onDocumentEscape(event: Event): void {
    if (!this.confirming()) return;
    event.preventDefault();
    event.stopPropagation();
    this.cancelConfirm();
  }

  protected openConfirm(): void {
    const active = this.document.activeElement;
    this.returnFocusEl =
      active instanceof HTMLElement ? active : (this.submitBtn()?.nativeElement ?? null);
    this.confirming.set(true);
    this.pendingFocusTarget.set('cancel');
  }

  protected cancelConfirm(): void {
    if (!this.confirming()) return;
    this.closeNativeDialog();
    this.confirming.set(false);
    this.pendingFocusTarget.set('trigger');
  }

  protected onDialogCancel(event: Event): void {
    event.preventDefault();
    this.cancelConfirm();
  }

  protected onDialogBackdropClick(event: MouseEvent): void {
    if (event.target === this.confirmDialog()?.nativeElement) {
      this.cancelConfirm();
    }
  }

  protected onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancelConfirm();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = this.confirmDialog()?.nativeElement;
    if (!dialog) return;

    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusables.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const active = this.document.activeElement as HTMLElement | null;
    const currentIndex = active ? focusables.indexOf(active) : -1;
    const nextIndex = event.shiftKey
      ? currentIndex <= 0
        ? focusables.length - 1
        : currentIndex - 1
      : currentIndex === -1 || currentIndex >= focusables.length - 1
        ? 0
        : currentIndex + 1;

    event.preventDefault();
    focusables[nextIndex].focus();
  }

  protected save(): void {
    if (this.submitted()) return;
    this.saved.set({ ...this.form.getRawValue() });
    this.justSaved.set(true);
    setTimeout(() => this.justSaved.set(false), 1800);
  }

  protected discard(): void {
    this.form.setValue(this.saved());
  }

  protected restore(): void {
    this.form.setValue(Object.fromEntries(WORKSPACE_FILES.map((f) => [f.id, f.original])));
    this.saved.set(this.form.getRawValue());
  }

  protected confirm(): void {
    this.closeNativeDialog();
    this.saved.set({ ...this.form.getRawValue() });
    this.submitted.set(true);
    this.form.disable();
    this.confirming.set(false);
    this.pendingFocusTarget.set('reopen');
  }

  private closeNativeDialog(): void {
    const dialog = this.confirmDialog()?.nativeElement;
    if (!dialog) return;
    if (typeof dialog.close === 'function') {
      if (dialog.open) {
        dialog.close();
      }
    } else {
      dialog.removeAttribute('open');
    }
  }

  protected reopen(): void {
    this.form.enable();
    this.submitted.set(false);
  }
}
