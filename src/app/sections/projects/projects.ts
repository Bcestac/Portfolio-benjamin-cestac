import { ChangeDetectionStrategy, Component, Injector, afterNextRender, inject, signal } from '@angular/core';
import { ArrowLeft, ChevronUp, LucideAngularModule } from 'lucide-angular';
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
  protected readonly icons = { ArrowLeft, ChevronUp };

  protected readonly scroll = inject(ScrollService);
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
        this.scroll.refresh();
        if (!value) return;
        const detail = document.getElementById(`detail-${id}`);
        if (!detail) return;
        if (this.scroll.horizontal()) {
          const firstStage = detail.querySelector<HTMLButtonElement>('app-stage-indicator button');
          if (firstStage) this.scroll.focus(firstStage);
        }
        this.scroll.scrollTo(detail, this.scroll.horizontal() ? 0 : -(this.navOffset() + 16));
      },
      { injector: this.injector },
    );
  }

  /** Close from the end of the demo and bring the visitor back to the card. */
  protected close(id: string): void {
    this.setOpen(id, false);
    afterNextRender(() => {
      const card = document.getElementById(`card-${id}`);
      if (!card) return;
      if (this.scroll.horizontal()) {
        const toggle = card.querySelector<HTMLButtonElement>('button[aria-expanded]');
        if (toggle) this.scroll.focus(toggle);
        this.scroll.scrollTo(card, 0, true);
      } else {
        this.scroll.scrollTo(card, -(this.navOffset() + 16));
      }
    }, { injector: this.injector });
  }

  private navOffset(): number {
    return document.querySelector('header')?.getBoundingClientRect().height ?? 72;
  }
}
