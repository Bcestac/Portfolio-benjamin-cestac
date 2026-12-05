import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { LanguageService } from '../../../../core/services/language.service';
import { CORRECTION_STATES, CorrectionState } from '../../mock/challenge-attempt.mock';
import { AqFrame } from '../../ui/aq-frame/aq-frame';

const STAGES = ['received', 'running', 'publishing'] as const;
const STEP_MS = 1300;

/**
 * Stage 2: the correction runs in the background and the student never has to wait on it. The
 * demo replays it as a timeline and lets you pick the simulated outcome: completed, does not
 * compile, or grading error (which is not a zero grade and can be regraded).
 */
@Component({
  selector: 'app-challenge-correction-demo',
  imports: [AqFrame],
  templateUrl: './challenge-correction-demo.html',
  styleUrl: './challenge-correction-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCorrectionDemo {
  protected readonly i18n = inject(LanguageService);
  protected readonly stages = STAGES;
  protected readonly outcomes = CORRECTION_STATES.filter((s) => s !== 'evaluating');

  protected readonly outcome = signal<Exclude<CorrectionState, 'evaluating'>>('completed');
  /** 0..3: how many timeline steps are finished. */
  protected readonly step = signal(0);
  protected readonly running = computed(() => this.step() < STAGES.length);
  protected readonly state = computed<CorrectionState>(() => (this.running() ? 'evaluating' : this.outcome()));
  private timer?: ReturnType<typeof setInterval>;

  constructor() {
    this.play();
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected choose(outcome: Exclude<CorrectionState, 'evaluating'>): void {
    this.outcome.set(outcome);
    this.play();
  }

  protected play(): void {
    clearInterval(this.timer);
    this.step.set(0);
    this.timer = setInterval(() => {
      this.step.update((s) => s + 1);
      if (!this.running()) clearInterval(this.timer);
    }, STEP_MS);
  }

  protected stageState(i: number): 'done' | 'active' | 'pending' {
    // A failed run stops at the stage where it broke: "running" for both failure kinds.
    const failedAt = this.outcome() === 'completed' ? STAGES.length : 1;
    if (!this.running() && i >= failedAt) return 'pending';
    return i < this.step() ? 'done' : i === this.step() && this.running() ? 'active' : 'pending';
  }
}
