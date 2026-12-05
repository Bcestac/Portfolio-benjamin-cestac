import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Isolation boundary for the original product look (Aulaquest, arcade dark). It resets everything
 * inherited from the portfolio and defines the product's own design tokens, so nothing here
 * depends on, or leaks into, the portfolio's global styles.
 */
@Component({
  selector: 'aq-frame',
  template: '<ng-content />',
  styleUrl: './aq-frame.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AqFrame {}
