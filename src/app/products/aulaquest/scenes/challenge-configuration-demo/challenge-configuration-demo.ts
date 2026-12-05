import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { startWith } from 'rxjs';
import { LanguageService } from '../../../../core/services/language.service';
import { ChallengeAuthoringMock, DIFFICULTIES, TECHNOLOGIES } from '../../mock/challenge-authoring.mock';
import { AqFrame } from '../../ui/aq-frame/aq-frame';

type Step = 'challenge' | 'rules' | 'course' | 'content' | 'review';
const STEPS: readonly Step[] = ['challenge', 'rules', 'course', 'content', 'review'];

/**
 * Stage 5: the teacher's five-step wizard (Challenge, Rules, Course, Content, Review) rebuilt on
 * Reactive Forms. Each step gates the next one like the original; saving goes through a local mock.
 */
@Component({
  selector: 'app-challenge-configuration-demo',
  imports: [AqFrame, ReactiveFormsModule],
  providers: [ChallengeAuthoringMock],
  templateUrl: './challenge-configuration-demo.html',
  styleUrl: './challenge-configuration-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeConfigurationDemo {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ChallengeAuthoringMock);
  protected readonly i18n = inject(LanguageService);

  protected readonly steps = STEPS;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly technologies = TECHNOLOGIES;

  protected readonly form = this.fb.group({
    challenge: this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(80)]],
      type: this.fb.control<'theoretical' | 'practical' | ''>('', Validators.required),
      description: [''],
    }),
    rules: this.fb.group({
      difficulty: ['MEDIUM'],
      threshold: [60, [Validators.required, Validators.min(0), Validators.max(100)]],
      lives: ['STANDARD'],
      retries: [1, [Validators.min(0), Validators.max(10)]],
      timeLimit: this.fb.control<number | null>(null, Validators.min(1)),
    }),
    course: this.fb.group({
      opens: [''],
      closes: [''],
      mandatory: [true],
    }),
    content: this.fb.group({
      technologies: this.fb.control<string[]>([]),
      questions: this.fb.array<FormControl<string>>([]),
    }),
  });

  protected readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { initialValue: this.form.getRawValue() });

  protected readonly index = signal(0);
  protected readonly reached = signal(0);
  /** Step whose "next" was attempted while invalid: only then are errors shown. */
  protected readonly tried = signal<Step | null>(null);
  protected readonly saving = signal(false);
  protected readonly saved = signal<string | null>(null);

  protected readonly step = computed(() => STEPS[this.index()]);
  protected readonly isPractical = computed(() => this.value().challenge?.type === 'practical');
  protected readonly xp = computed(() => DIFFICULTIES.find((d) => d.id === this.value().rules?.difficulty)?.xp ?? 0);
  protected readonly stepValid = computed(() => this.validFor(this.step()));
  protected readonly showErrors = computed(() => this.tried() === this.step());
  protected readonly questions = this.form.controls.content.controls.questions;

  protected summary = computed(() => {
    const v = this.value();
    const time = v.rules?.timeLimit;
    const techs = v.content?.technologies ?? [];
    const questions = (v.content?.questions ?? []).filter((q) => q.trim()).length;
    return [
      { step: 'challenge' as Step, label: 'name', value: v.challenge?.title ?? '' },
      { step: 'challenge' as Step, label: 'type', value: this.i18n.t('aq.config.type.' + (v.challenge?.type || 'practical') + '.title') },
      { step: 'rules' as Step, label: 'difficulty', value: `${this.i18n.t('aq.config.difficulty.' + v.rules?.difficulty)} · ${this.xp()} XP` },
      { step: 'rules' as Step, label: 'threshold', value: `${v.rules?.threshold}/100` },
      { step: 'rules' as Step, label: 'attempts', value: `${v.rules?.retries}` },
      { step: 'rules' as Step, label: 'time', value: time ? `${time} min` : this.i18n.t('aq.config.noLimit') },
      { step: 'course' as Step, label: 'mandatory', value: this.i18n.t(v.course?.mandatory ? 'aq.config.yes' : 'aq.config.no') },
      { step: 'content' as Step, label: 'content', value: this.isPractical() ? techs.join(', ') : `${questions} ${this.i18n.t('aq.config.questionsCount')}` },
    ];
  });

  protected canOpen(i: number): boolean {
    return i <= this.reached();
  }

  protected go(i: number): void {
    if (this.canOpen(i)) this.index.set(i);
  }

  protected back(): void {
    this.index.update((i) => Math.max(0, i - 1));
  }

  protected next(): void {
    if (!this.stepValid()) {
      this.tried.set(this.step());
      return;
    }
    const to = Math.min(STEPS.length - 1, this.index() + 1);
    this.index.set(to);
    this.reached.update((r) => Math.max(r, to));
    this.tried.set(null);
  }

  protected async finish(): Promise<void> {
    const v = this.form.getRawValue();
    this.saving.set(true);
    const result = await this.api.save({ title: v.challenge.title, type: (v.challenge.type || 'practical') as 'theoretical' | 'practical' });
    this.saving.set(false);
    this.saved.set(result.title);
  }

  protected restart(): void {
    this.form.reset();
    this.questions.clear();
    this.index.set(0);
    this.reached.set(0);
    this.tried.set(null);
    this.saved.set(null);
  }

  protected toggleTech(tech: string): void {
    const control = this.form.controls.content.controls.technologies;
    const current = control.value;
    control.setValue(current.includes(tech) ? current.filter((t) => t !== tech) : [...current, tech]);
  }

  protected hasTech(tech: string): boolean {
    return (this.value().content?.technologies ?? []).includes(tech);
  }

  protected addQuestion(): void {
    this.questions.push(this.fb.control(''));
  }

  protected removeQuestion(i: number): void {
    this.questions.removeAt(i);
  }

  protected invalid(group: 'challenge' | 'rules', name: string): boolean {
    const control = (this.form.controls[group] as FormGroup).get(name);
    return this.showErrors() && !!control?.invalid;
  }

  private validFor(step: Step): boolean {
    const v = this.value();
    switch (step) {
      case 'challenge':
        return this.form.controls.challenge.valid;
      case 'rules':
        return this.form.controls.rules.valid;
      case 'content':
        return v.challenge?.type === 'practical'
          ? (v.content?.technologies ?? []).length > 0
          : (v.content?.questions ?? []).some((q) => q.trim().length > 0);
      default:
        return true;
    }
  }
}
