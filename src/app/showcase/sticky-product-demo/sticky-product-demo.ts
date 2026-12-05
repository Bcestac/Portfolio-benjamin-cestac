import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, Type, effect, input, signal } from '@angular/core';
import { ProjectShowcaseConfig } from '../models/showcase.model';
import { ProductViewport } from '../product-viewport/product-viewport';

/**
 * The product window with every stage's screen stacked inside it. Screens load lazily the first
 * time they become active and then stay mounted, so what the visitor did in them is kept.
 */
@Component({
  selector: 'app-sticky-product-demo',
  imports: [ProductViewport, NgComponentOutlet],
  templateUrl: './sticky-product-demo.html',
  styleUrl: './sticky-product-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StickyProductDemo {
  readonly config = input.required<ProjectShowcaseConfig>();
  readonly active = input.required<number>();

  protected readonly scenes = signal<Record<string, Type<unknown>>>({});
  private readonly requested = new Set<string>();

  constructor() {
    effect(() => {
      const stage = this.config().stages[this.active()];
      if (!stage || this.requested.has(stage.id)) return;
      this.requested.add(stage.id);
      void stage.load().then((component) => this.scenes.update((s) => ({ ...s, [stage.id]: component })));
    });
  }
}
