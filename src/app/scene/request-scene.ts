import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { ScrollService } from '../core/services/scroll.service';
import { ThemeService } from '../core/services/theme.service';
import type { RequestSceneEngine, SceneStyle } from './request-scene.engine';

/** Fixed full-viewport canvas behind the page. Three.js is loaded lazily. */
@Component({
  selector: 'app-request-scene',
  templateUrl: './request-scene.html',
  styleUrl: './request-scene.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestScene {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly scroll = inject(ScrollService);
  private readonly theme = inject(ThemeService);
  private readonly engine = signal<RequestSceneEngine | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    let cancelled = false;
    let engine: RequestSceneEngine | null = null;

    const onResize = () => engine?.resize();
    const onPointer = (e: PointerEvent) =>
      engine?.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    const onVisibility = () => (document.hidden ? engine?.stop() : engine?.start());

    // Load Three.js after the first paint so the title screen is never blocked.
    const boot = async () => {
      const [THREE, { RequestSceneEngine }] = await Promise.all([import('three'), import('./request-scene.engine')]);
      if (cancelled) return;
      engine = new RequestSceneEngine(THREE, this.canvas().nativeElement, this.readColors());
      engine.resize();
      engine.setProgress(this.scroll.progress());
      engine.start();
      window.addEventListener('resize', onResize);
      window.addEventListener('pointermove', onPointer, { passive: true });
      document.addEventListener('visibilitychange', onVisibility);
      this.engine.set(engine);
    };
    setTimeout(() => void boot(), 0);

    effect(() => this.engine()?.setProgress(this.scroll.progress()));
    effect(() => {
      this.theme.theme(); // re-read CSS variables whenever the theme changes
      queueMicrotask(() => this.engine()?.setColors(this.readColors()));
    });

    destroyRef.onDestroy(() => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      engine?.dispose();
    });
  }

  /** Reads the active theme's --scene-* tokens. */
  private readColors(): SceneStyle {
    const css = getComputedStyle(document.documentElement);
    const get = (name: string) => css.getPropertyValue(name).trim();
    const num = (name: string) => Number.parseFloat(get(name)) || 0;
    return {
      line: get('--scene-line'),
      dust: get('--scene-dust'),
      accent: get('--scene-accent'),
      glow: get('--scene-glow'),
      fog: get('--scene-fog'),
      lineOpacity: num('--scene-line-opacity'),
      dustOpacity: num('--scene-dust-opacity'),
      glowOpacity: num('--scene-glow-opacity'),
      additive: num('--scene-additive') > 0,
    };
  }
}
