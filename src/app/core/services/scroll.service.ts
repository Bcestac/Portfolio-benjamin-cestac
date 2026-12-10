import { Injectable, inject, signal } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { CapabilityService } from './capability.service';

gsap.registerPlugin(ScrollTrigger);

/**
 * Single owner of page scroll: Lenis (smooth scroll) driven by the GSAP ticker,
 * plus a normalised 0..1 `progress` for the 3D scene.
 */
@Injectable({ providedIn: 'root' })
export class ScrollService {
  private readonly capability = inject(CapabilityService);
  private lenis?: Lenis;
  private started = false;

  /** Whole-page scroll progress, 0..1. */
  readonly progress = signal(0);

  /** Current scroll offset in px (Lenis-synced), for UI that follows the page. */
  readonly scrollY = signal(0);

  init(): void {
    if (this.started) return;
    this.started = true;

    if (!this.capability.reducedMotion) {
      this.lenis = new Lenis({ lerp: 0.1, anchors: true });
      this.lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => this.lenis?.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    }

    ScrollTrigger.create({
      trigger: document.documentElement,
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        this.progress.set(self.progress);
        this.scrollY.set(self.scroll());
      },
    });
  }

  scrollTo(target: string | number | HTMLElement, offset = 0): void {
    if (this.lenis) {
      this.lenis.scrollTo(target, { offset });
      return;
    }
    if (typeof target === "number") window.scrollTo({ top: target });
    else {
      const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset });
    }
  }
}
