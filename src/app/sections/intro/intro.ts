import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, inject } from '@angular/core';
import { gsap } from 'gsap';
import { CapabilityService } from '../../core/services/capability.service';
import { LanguageService } from '../../core/services/language.service';
import { ScrollService } from '../../core/services/scroll.service';
import { PROFILE } from '../../data/profile.data';

/** Title screen: the first thing a visitor sees. START sends the "request" into the tunnel. */
@Component({
  selector: 'app-intro',
  templateUrl: './intro.html',
  styleUrl: './intro.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Intro {
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly scroll = inject(ScrollService);
  protected readonly i18n = inject(LanguageService);
  protected readonly profile = PROFILE;

  /** "Benjamín Cestac" -> ['Benjamín', 'Cestac'] */
  protected readonly nameParts = PROFILE.name.split(' ');

  constructor() {
    const capability = inject(CapabilityService);
    const destroyRef = inject(DestroyRef);

    // Scroll-linked exit: the title screen scales up and dissolves as the camera enters the tunnel.
    afterNextRender(() => {
      if (!capability.immersive) return;
      const ctx = gsap.context(() => {
        gsap.to('.intro__frame', {
          scale: 1.12,
          opacity: 0,
          ease: 'none',
          scrollTrigger: { trigger: this.host.nativeElement, start: 'top top', end: 'bottom 30%', scrub: true },
        });
      }, this.host.nativeElement);
      destroyRef.onDestroy(() => ctx.revert());
    });
  }

  protected start(): void {
    this.scroll.scrollTo('#work');
  }

  /** Press Enter to start, but only while the title screen is on view. */
  @HostListener('document:keydown.enter', ['$event'])
  protected onEnter(event: Event): void {
    const view = this.document.defaultView;
    const target = event.target as HTMLElement | null;
    if (!view || view.scrollY > view.innerHeight * 0.4) return;
    if (target?.closest('a, button, input, textarea, select')) return; // keep native behaviour
    this.start();
  }
}
