import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AppreciationButton } from '../appreciation-button/appreciation-button';
import { BackToTop } from '../back-to-top/back-to-top';
import { ScrollNavigation } from '../scroll-navigation/scroll-navigation';

/** Viewport-fixed layer holding the scroll rail (right, centred) and the two organic buttons (bottom right). */
@Component({
  selector: 'app-floating-controls',
  imports: [ScrollNavigation, AppreciationButton, BackToTop],
  template: `
    <app-scroll-navigation />
    <div class="fc__stack">
      <app-appreciation-button />
      <app-back-to-top />
    </div>
  `,
  styleUrl: './floating-controls.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FloatingControls {}
