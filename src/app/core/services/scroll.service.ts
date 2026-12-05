import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const SECTION_STOPS = [
  { id: 'top', labelKey: 'floating.nav.home' },
  { id: 'work', labelKey: 'floating.nav.work' },
  { id: 'about', labelKey: 'floating.nav.about' },
  { id: 'stack', labelKey: 'floating.nav.stack' },
  { id: 'contact', labelKey: 'floating.nav.contact' },
] as const;

const LOCAL_INPUT = 'input, textarea, select, [contenteditable], [role="textbox"], [role="slider"], [role="combobox"], dialog, [role="dialog"], [data-demo-input]';

/** Owns the active scroll axis and shares the real scroll position with the UI and scene. */
@Injectable({ providedIn: 'root' })
export class ScrollService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly wide = matchMedia('(min-width: 1024px) and (min-height: 640px)');
  private readonly experimental = new URLSearchParams(location.search).get('nav') === 'horizontal';
  private readonly axis = signal(this.experimental && this.wide.matches && !this.reduced.matches);
  readonly horizontal = this.axis.asReadonly();
  private readonly motion = signal(this.reduced.matches);
  readonly reducedMotion = this.motion.asReadonly();
  readonly progress = signal(0);
  readonly scrollY = signal(0);
  readonly scrollX = signal(0);
  readonly sectionPosition = signal(0);
  readonly horizontalLayout = signal(0);

  private viewport!: HTMLElement;
  private track!: HTMLElement;
  private lenis?: Lenis;
  private stop?: () => void;
  private sectionOffsets: number[] = [];
  private horizontalWidth = 0;
  private readonly tick = (time: number) => this.lenis?.raf(time * 1000);

  init(viewport: HTMLElement, track: HTMLElement): void {
    this.viewport = viewport;
    this.track = track;
    const listeners = new AbortController();
    const { signal } = listeners;
    let frame = 0;
    let pendingSection: HTMLElement | undefined;

    const changeMode = () => {
      this.motion.set(this.reduced.matches);
      const horizontal = this.experimental && this.wide.matches && !this.reduced.matches;
      if (horizontal !== this.horizontal()) {
        const index = this.horizontal()
          ? Math.floor(this.sectionPosition() + 0.001)
          : SECTION_STOPS.reduce((index, { id }, next) =>
              (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= 100 ? next : index, 0);
        pendingSection ??= document.getElementById(SECTION_STOPS[Math.max(0, index)].id) ?? undefined;
        this.axis.set(horizontal);
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        this.connect();
        if (pendingSection) this.scrollTo(pendingSection, 0, true);
        pendingSection = undefined;
      });
    };

    this.wide.addEventListener('change', changeMode, { signal });
    this.reduced.addEventListener('change', changeMode, { signal });
    document.addEventListener('click', this.followAnchor, { signal });
    document.addEventListener('keydown', this.onKey, { signal });
    window.addEventListener('popstate', this.restoreAnchor, { signal });
    window.addEventListener('hashchange', this.restoreAnchor, { signal });
    gsap.ticker.add(this.tick);
    gsap.ticker.lagSmoothing(0);
    this.connect();
    if (this.horizontal()) this.restoreAnchor();

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(frame);
      listeners.abort();
      this.disconnect();
      gsap.ticker.remove(this.tick);
    });
  }

  /** Layouts in the horizontal track share a coordinate space even while it is moving. */
  leftOf(element: HTMLElement): number {
    return element.getBoundingClientRect().left - this.track.getBoundingClientRect().left;
  }

  refresh(): void {
    if (this.horizontal()) {
      this.measureHorizontal();
    } else {
      ScrollTrigger.refresh();
    }
  }

  scrollTo(target: string | number | HTMLElement, offset = 0, immediate = false): void {
    const el = typeof target === 'string' ? this.anchor(target) : target;
    if (el == null) return;
    if (this.horizontal()) {
      this.lenis?.scrollTo(typeof el === 'number' ? el : this.leftOf(el), { offset, immediate });
    } else if (this.lenis) {
      this.lenis.scrollTo(el, { offset, immediate });
    } else {
      const top = typeof el === 'number' ? el : el.getBoundingClientRect().top + window.scrollY + offset;
      window.scrollTo({ top, behavior: 'instant' });
    }
  }

  focus(element: HTMLElement): void {
    if (element.tabIndex < 0 && !element.hasAttribute('tabindex')) element.tabIndex = -1;
    element.focus({ preventScroll: true });
  }

  goToAnchor(hash: string): void {
    const element = this.anchor(hash);
    if (!element) return;
    if (location.hash !== hash) history.pushState(null, '', hash);
    const label = element.getAttribute('aria-labelledby');
    this.focus((label && document.getElementById(label)) || element);
    this.scrollTo(element);
  }

  private anchor(hash: string): HTMLElement | null {
    if (!hash.startsWith('#') || hash.length < 2) return null;
    try {
      return document.getElementById(decodeURIComponent(hash.slice(1)));
    } catch {
      return null;
    }
  }

  private disconnect(): void {
    this.stop?.();
    this.stop = undefined;
    this.lenis?.destroy();
    this.lenis = undefined;
  }

  private connect(): void {
    this.disconnect();
    if (this.horizontal()) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      this.scrollY.set(0);
      this.lenis = new Lenis({
        wrapper: this.viewport,
        content: this.track,
        orientation: 'horizontal',
        gestureOrientation: 'both',
        lerp: 0.14,
        allowNestedScroll: true,
        autoResize: false,
        prevent: (element) => element.matches(LOCAL_INPUT),
      });
      const observer = new ResizeObserver(() => this.measureHorizontal());
      observer.observe(this.viewport);
      observer.observe(this.track);
      this.viewport.addEventListener('scroll', this.readHorizontal, { passive: true });
      this.stop = () => {
        observer.disconnect();
        this.viewport.removeEventListener('scroll', this.readHorizontal);
        this.horizontalWidth = 0;
      };
      this.measureHorizontal();
      return;
    }

    if (!this.reduced.matches) {
      this.lenis = new Lenis({ lerp: 0.1, anchors: true });
      this.lenis.on('scroll', ScrollTrigger.update);
    }
    this.scrollX.set(0);
    const read = () => {
      this.scrollY.set(window.scrollY);
      this.progress.set(window.scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
    };
    const trigger = ScrollTrigger.create({ start: 0, end: 'max', onUpdate: read, onRefresh: read });
    this.stop = () => trigger.kill();
    read();
  }

  private measureHorizontal(): void {
    const width = this.viewport.clientWidth;
    const preservePosition = this.horizontalWidth > 0 && this.horizontalWidth !== width;
    const position = this.sectionPosition();
    this.horizontalWidth = width;
    this.sectionOffsets = SECTION_STOPS.map(({ id }) => this.leftOf(document.getElementById(id)!));
    this.lenis?.resize();
    if (preservePosition) {
      const index = Math.floor(position);
      const start = this.sectionOffsets[index];
      const end = this.sectionOffsets[index + 1] ?? start;
      this.scrollTo(start + (end - start) * (position - index), 0, true);
    }
    this.horizontalLayout.update((version) => version + 1);
    this.readHorizontal();
  }

  private readonly readHorizontal = () => {
    const x = this.viewport.scrollLeft;
    const max = Math.max(1, this.viewport.scrollWidth - this.viewport.clientWidth);
    this.scrollX.set(x);
    this.progress.set(Math.max(0, Math.min(1, x / max)));
    const index = this.sectionOffsets.reduce((index, left, next) => left <= x + 1 ? next : index, 0);
    const start = this.sectionOffsets[index];
    const end = this.sectionOffsets[index + 1] ?? start;
    const fraction = end > start ? Math.max(0, (x - start) / (end - start)) : 0;
    this.sectionPosition.set(index + fraction);
  };

  private readonly restoreAnchor = () => {
    if (!this.horizontal()) return;
    const el = this.anchor(location.hash) ?? document.getElementById('top');
    if (el && this.viewport.contains(el)) this.scrollTo(el, 0, true);
  };

  private readonly followAnchor = (event: MouseEvent) => {
    if (!this.horizontal() || event.defaultPrevented || event.button || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const el = this.anchor(link.hash);
    if (!el || !this.viewport.contains(el)) return;
    event.preventDefault();
    this.goToAnchor(link.hash);
  };

  private readonly onKey = (event: KeyboardEvent) => {
    if (!this.horizontal() || event.defaultPrevented || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey || event.isComposing) return;
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!direction || (event.target as Element | null)?.closest(LOCAL_INPUT)) return;
    event.preventDefault();
    this.scrollTo(this.viewport.scrollLeft + direction * this.viewport.clientWidth * 0.52);
  };
}
