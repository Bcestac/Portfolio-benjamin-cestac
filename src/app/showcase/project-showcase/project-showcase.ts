import { Injector, DestroyRef, ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild, viewChildren } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Project } from '../../core/models/project.model';
import { LanguageService } from '../../core/services/language.service';
import { CapabilityService } from '../../core/services/capability.service';
import { ScrollService } from '../../core/services/scroll.service';
import { TECHNOLOGIES } from '../../data/technologies.data';
import { TechBadge } from '../../shared/components/tech-badge/tech-badge';
import { Reveal } from '../../shared/directives/reveal.directive';
import { ProjectShowcaseConfig } from '../models/showcase.model';
import { ProjectStory } from '../project-story/project-story';
import { StageIndicator } from '../stage-indicator/stage-indicator';
import { StickyProductDemo } from '../sticky-product-demo/sticky-product-demo';

/**
 * Sticky product storytelling. On desktop the product window stays pinned while the story texts
 * scroll past; each text activates its stage. On small screens (or with the manual stepper) the
 * stages are shown one at a time, with no pinned elements.
 */
@Component({
  selector: 'app-project-showcase',
  imports: [StickyProductDemo, ProjectStory, StageIndicator, TechBadge, Reveal],
  templateUrl: './project-showcase.html',
  styleUrl: './project-showcase.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectShowcase {
  private readonly scroll = inject(ScrollService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly capability = inject(CapabilityService);
  protected readonly i18n = inject(LanguageService);

  readonly project = input.required<Project>();
  readonly config = input.required<ProjectShowcaseConfig>();
  /** Embedded under a project card that already shows the title, summary and stack. */
  readonly embedded = input(false);

  private readonly stories = viewChildren<ElementRef<HTMLElement>>('story');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');
  private readonly demo = viewChild<ElementRef<HTMLElement>>('demo');

  protected readonly active = signal(0);
  protected readonly progress = signal(0);
  /** Small screens: no pinning, one stage at a time. */
  protected readonly stacked = signal(typeof matchMedia === 'function' && !matchMedia('(min-width: 1024px)').matches);
  private readonly ready = signal(false);
  private ctx?: gsap.Context;

  /** Desktop: screen and text swap sides on every other stage. */
  protected readonly flipped = computed(() => !this.stacked() && this.active() % 2 === 1);
  private wasFlipped = false;

  protected readonly key = computed(() => this.config().i18nKey);
  protected readonly indicatorStages = computed(() =>
    this.config().stages.map((s) => ({ id: s.id, labelKey: `${this.key()}.stages.${s.id}.label` })),
  );
  protected readonly techNames = computed(() =>
    this.project().technologies.map((id) => TECHNOLOGIES.find((t) => t.id === id)?.name ?? id),
  );

  constructor() {
    afterNextRender(() => {
      const mq = window.matchMedia('(min-width: 1024px)');
      const update = () => this.stacked.set(!mq.matches);
      update();
      mq.addEventListener('change', update);
      this.destroyRef.onDestroy(() => mq.removeEventListener('change', update));
      this.ready.set(true);
    });

    // (Re)build the scroll triggers whenever the layout mode changes.
    effect(() => {
      const stacked = this.stacked();
      if (!this.ready()) return;
      untracked(() => this.build(stacked));
    });

    effect(() => {
      if (this.stacked()) {
        const n = this.config().stages.length;
        this.progress.set(n > 1 ? this.active() / (n - 1) : 1);
      }
    });

    // FLIP: when the sides swap, slide the screen and the texts from where they were.
    effect(() => {
      const flipped = this.flipped();
      if (flipped === this.wasFlipped) return;
      this.wasFlipped = flipped;
      const els = [this.demo()?.nativeElement, this.stories()[0]?.nativeElement?.parentElement].filter((e): e is HTMLElement => !!e);
      const first = els.map((e) => e.getBoundingClientRect().left);
      const reduced = this.capability.reducedMotion;
      afterNextRender(
        () => {
          if (reduced) return;
          els.forEach((e, i) =>
            gsap.fromTo(e, { x: first[i] - e.getBoundingClientRect().left }, { x: 0, duration: 0.7, ease: 'power3.out', clearProps: 'transform' }),
          );
        },
        { injector: this.injector },
      );
    });

    this.destroyRef.onDestroy(() => this.ctx?.revert());
  }

  protected goTo(index: number): void {
    this.active.set(index);
    if (this.stacked()) return;
    const story = this.stories()[index]?.nativeElement;
    if (story) this.scroll.scrollTo(story, -window.innerHeight * 0.12);
  }

  private build(stacked: boolean): void {
    this.ctx?.revert();
    this.ctx = undefined;
    if (stacked) return;

    this.ctx = gsap.context(() => {
      this.stories().forEach((ref, i) => {
        ScrollTrigger.create({
          trigger: ref.nativeElement,
          start: 'top 60%',
          end: 'bottom 60%',
          onToggle: (self) => {
            if (self.isActive) this.active.set(i);
          },
        });
      });
      const body = this.body()?.nativeElement;
      if (body) {
        ScrollTrigger.create({
          trigger: body,
          start: 'top 60%',
          end: 'bottom 60%',
          onUpdate: (self) => this.progress.set(self.progress),
        });
      }
    });
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }
}
