import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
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
  protected readonly i18n = inject(LanguageService);
  protected readonly files = WORKSPACE_FILES;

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

  protected select(id: string): void {
    this.current.set(id);
  }

  @HostListener('keydown.control.s', ['$event'])
  protected onSaveKey(event: Event): void {
    event.preventDefault();
    this.save();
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
    this.saved.set({ ...this.form.getRawValue() });
    this.submitted.set(true);
    this.form.disable();
    this.confirming.set(false);
  }

  protected reopen(): void {
    this.form.enable();
    this.submitted.set(false);
  }
}
