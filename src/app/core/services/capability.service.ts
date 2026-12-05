import { Injectable } from '@angular/core';

/**
 * Decides whether the immersive (WebGL + smooth scroll) experience is appropriate.
 * Falls back to the plain 2D page for reduced motion, weak hardware or no WebGL.
 */
@Injectable({ providedIn: 'root' })
export class CapabilityService {
  readonly reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly webgl = this.detectWebgl();
  readonly lowPower = this.detectLowPower();

  /** True when the 3D scene should render. */
  readonly immersive = !this.reducedMotion && this.webgl && !this.lowPower;

  private detectWebgl(): boolean {
    try {
      const canvas = document.createElement('canvas');
      return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
    } catch {
      return false;
    }
  }

  private detectLowPower(): boolean {
    const nav = navigator as Navigator & { deviceMemory?: number };
    return (nav.hardwareConcurrency ?? 8) < 4 || (nav.deviceMemory ?? 8) < 4;
  }
}
