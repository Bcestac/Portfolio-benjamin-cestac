import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';

export interface IndicatorStage {
  readonly id: string;
  readonly labelKey: string;
}

/** Stage stepper + scroll progress. Buttons give manual navigation, so scrolling is optional. */
@Component({
  selector: 'app-stage-indicator',
  templateUrl: './stage-indicator.html',
  styleUrl: './stage-indicator.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StageIndicator {
  protected readonly i18n = inject(LanguageService);

  readonly stages = input.required<readonly IndicatorStage[]>();
  readonly active = input.required<number>();
  /** 0..1 progress through the whole showcase. */
  readonly progress = input(0);
  readonly selected = output<number>();

  protected readonly percent = computed(() => Math.round(this.progress() * 100));
}
