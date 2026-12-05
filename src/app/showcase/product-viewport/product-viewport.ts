import { LanguageService } from '../../core/services/language.service';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal, viewChild } from '@angular/core';
import { ScrollService } from '../../core/services/scroll.service';

/**
 * Minimal browser-style window that shows a product screen at its design size and scales it to the
 * available width (uniformly, so proportions are never distorted). Interactions keep working
 * because only a CSS transform is applied.
 */
@Component({
  selector: 'app-product-viewport',
  templateUrl: './product-viewport.html',
  styleUrl: './product-viewport.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductViewport {
  protected readonly i18n = inject(LanguageService);
  protected readonly scroll = inject(ScrollService);
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  readonly productName = input.required<string>();
  readonly label = input('');
  /** Below this the screen stops shrinking and the window scrolls sideways instead, to stay legible. */
  readonly minScale = input(0.68);

  private readonly screen = viewChild.required<ElementRef<HTMLElement>>('screen');
  protected readonly scale = signal(1);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.screen().nativeElement;
      const update = () => this.scale.set(Math.max(Math.floor((el.clientWidth / this.width()) * 1000) / 1000 - 0.002, this.minScale()));
      update();
      const observer = new ResizeObserver(update);
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
