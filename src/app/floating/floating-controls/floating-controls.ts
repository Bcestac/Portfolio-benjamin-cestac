import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BackToTop } from '../back-to-top/back-to-top';
import { ScrollNavigation } from '../scroll-navigation/scroll-navigation';

/** Viewport-fixed layer holding the scroll rail (right, centred) and the back-to-top button (bottom right). */
@Component({
  selector: 'app-floating-controls',
  imports: [ScrollNavigation, BackToTop],
  template: `
    <app-scroll-navigation />
    <div class="fc__stack">
      <app-back-to-top />
    </div>
  `,
  styleUrl: './floating-controls.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FloatingControls {}
