import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';

/** Adds `.is-visible` the first time the element scrolls into view (styles in _animations.scss). */
@Directive({ selector: '[appReveal]' })
export class Reveal implements OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer?: IntersectionObserver;

  constructor() {
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') {
        this.el.classList.add('is-visible');
        return;
      }
      this.observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          this.el.classList.add('is-visible');
          this.observer?.disconnect();
        },
        { rootMargin: '0px 0px -10% 0px', threshold: 0.05 },
      );
      this.observer.observe(this.el);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
