import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';
import { PROJECTS } from '../../data/projects.data';
import { AULAQUEST_SHOWCASE } from '../../products/aulaquest/aulaquest.showcase';
import { POKEMON_SHOWCASE } from '../../products/pokemon-tcg/pokemon.showcase';
import { ProjectShowcaseConfig } from '../../showcase/models/showcase.model';
import { ProjectShowcase } from '../../showcase/project-showcase/project-showcase';
import { ProjectCard } from '../../shared/components/project-card/project-card';
import { SectionHeading } from '../../shared/components/section-heading/section-heading';
import { Reveal } from '../../shared/directives/reveal.directive';

/** Projects with an interactive product demo; the rest use the editorial card. */
const SHOWCASES: Record<string, ProjectShowcaseConfig> = {
  [AULAQUEST_SHOWCASE.id]: AULAQUEST_SHOWCASE,
  [POKEMON_SHOWCASE.id]: POKEMON_SHOWCASE,
};

@Component({
  selector: 'app-projects',
  imports: [SectionHeading, ProjectCard, ProjectShowcase, Reveal],
  templateUrl: './projects.html',
  styleUrl: './projects.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Projects {
  protected readonly i18n = inject(LanguageService);
  protected readonly projects = PROJECTS;
  protected readonly showcases = SHOWCASES;
}
