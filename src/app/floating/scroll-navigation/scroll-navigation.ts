import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LanguageService } from '../../core/services/language.service';
import { ScrollService } from '../../core/services/scroll.service';

interface Stop {
  readonly id: string;
  readonly labelKey: string;
}

/** Page sections in document order (ids match the real section elements). */
const STOPS: readonly Stop[] = [
  { id: 'top', labelKey: 'floating.nav.home' },
  { id: 'work', labelKey: 'floating.nav.work' },
  { id: 'about', labelKey: 'floating.nav.about' },
  { id: 'stack', labelKey: 'floating.nav.stack' },
  { id: 'contact', labelKey: 'floating.nav.contact' },
];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Vertical scroll-progress rail. `position` is continuous (0 = first section, N-1 = last) and is
 * derived from the *real* section rects every scroll tick, so tall/sticky sections and pinned
 * demos are accounted for: the rail advances while a section is being read, not just between them.
 */
@Component({
  selector: 'app-scroll-navigation',
  templateUrl: './scroll-navigation.html',
  styleUrl: './scroll-navigation.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScrollNavigation {
  private readonly document = inject(DOCUMENT);
  private readonly scroll = inject(ScrollService);
  protected readonly i18n = inject(LanguageService);

  protected readonly stops = STOPS;
  protected readonly last = STOPS.length - 1;

  /** Continuous position along the rail, 0..last. */
  protected readonly position = signal(0);
  protected readonly fraction = computed(() => this.position() / this.last);
  /** The section currently being read: the one whose start the reading line has already passed. */
  protected readonly activeIndex = computed(() => Math.min(this.last, Math.floor(this.position() + 0.001)));

  private elements: (HTMLElement | null)[] = [];

  constructor() {
    // Re-measure on every scroll tick (Lenis-synced via ScrollService.scrollY).
    effect(() => {
      this.scroll.scrollY();
      this.measure();
    });

    afterNextRender(() => {
      const view = this.document.defaultView;
      if (!view) return;
      const remeasure = () => {
        this.elements = [];
        this.measure();
      };
      view.addEventListener('resize', remeasure);
      // Pinned/sticky sections change layout when GSAP refreshes: keep the rail honest.
      ScrollTrigger.addEventListener('refresh', remeasure);
      inject(DestroyRef).onDestroy(() => {
        view.removeEventListener('resize', remeasure);
        ScrollTrigger.removeEventListener('refresh', remeasure);
      });
      remeasure();
    });
  }

  private measure(): void {
    const view = this.document.defaultView;
    if (!view) return;
    if (this.elements.length !== STOPS.length || this.elements.some((e) => !e)) {
      this.elements = STOPS.map((s) => this.document.getElementById(s.id));
      if (this.elements.some((e) => !e)) return; // sections not rendered yet
    }

    const root = this.document.documentElement;
    const vh = view.innerHeight;
    const max = Math.max(1, root.scrollHeight - vh);
    const sp = clamp01(view.scrollY / max);
    // Reading line: starts at the page top and sweeps down to 90% of the viewport at the very end,
    // so the first dot is exactly 0 at the top and the last one is always reachable.
    const line = vh * 0.9 * sp;

    const tops = this.elements.map((e) => e!.getBoundingClientRect().top);
    let i = 0;
    for (let k = 0; k < tops.length; k++) if (tops[k] <= line) i = k;
    const span = i < this.last ? tops[i + 1] - tops[i] : 0;
    const next = i < this.last && span > 0 ? i + clamp01((line - tops[i]) / span) : i;

    if (Math.abs(next - this.position()) > 0.0004) this.position.set(next);
  }
}
