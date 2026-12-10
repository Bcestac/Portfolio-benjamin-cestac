import { ChangeDetectionStrategy, Component, Injector, afterNextRender, inject, signal } from '@angular/core';
import { ChevronUp, LucideAngularModule } from 'lucide-angular';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LanguageService } from '../../core/services/language.service';
import { ScrollService } from '../../core/services/scroll.service';
import { PROJECTS } from '../../data/projects.data';
import { AULAQUEST_SHOWCASE } from '../../products/aulaquest/aulaquest.showcase';
import { POKEMON_SHOWCASE } from '../../products/pokemon-tcg/pokemon.showcase';
import { ProjectShowcaseConfig } from '../../showcase/models/showcase.model';
import { ProjectShowcase } from '../../showcase/project-showcase/project-showcase';
import { ProjectCard } from '../../shared/components/project-card/project-card';
import { SectionHeading } from '../../shared/components/section-heading/section-heading';
import { Reveal } from '../../shared/directives/reveal.directive';

/** Projects with an interactive product demo, revealed from the card's "view detail" button. */
const SHOWCASES: Record<string, ProjectShowcaseConfig> = {
  [AULAQUEST_SHOWCASE.id]: AULAQUEST_SHOWCASE,
  [POKEMON_SHOWCASE.id]: POKEMON_SHOWCASE,
};

@Component({
  selector: 'app-projects',
  imports: [SectionHeading, ProjectCard, ProjectShowcase, Reveal, LucideAngularModule],
  templateUrl: './projects.html',
  styleUrl: './projects.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Projects {
  protected readonly i18n = inject(LanguageService);
  protected readonly projects = PROJECTS;
  protected readonly showcases = SHOWCASES;
  protected readonly icons = { ChevronUp };

  private readonly scroll = inject(ScrollService);
  private readonly injector = inject(Injector);
  private readonly open = signal<Readonly<Record<string, boolean>>>({});

  protected isOpen(id: string): boolean {
    return !!this.open()[id];
  }

  protected setOpen(id: string, value: boolean): void {
    this.open.update((o) => ({ ...o, [id]: value }));
    // The demo is mounted/unmounted: let the page recompute pinned/sticky triggers and offsets.
    afterNextRender(
      () => {
        ScrollTrigger.refresh();
        if (value) this.scroll.scrollTo(`#detail-${id}`, -(this.navOffset() + 16));
      },
      { injector: this.injector },
    );
  }

  /** Close from the end of the demo and bring the visitor back to the card. */
  protected close(id: string): void {
    this.setOpen(id, false);
    afterNextRender(() => this.scroll.scrollTo(`#card-${id}`, -(this.navOffset() + 16)), { injector: this.injector });
  }

  private navOffset(): number {
    return document.querySelector('header')?.getBoundingClientRect().height ?? 72;
  }
}
