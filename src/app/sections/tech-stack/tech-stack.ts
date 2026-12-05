import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TechnologyCategory } from '../../core/models/technology.model';
import { LanguageService } from '../../core/services/language.service';
import { TECHNOLOGIES } from '../../data/technologies.data';
import { SectionHeading } from '../../shared/components/section-heading/section-heading';
import { Reveal } from '../../shared/directives/reveal.directive';

const CATEGORIES: readonly TechnologyCategory[] = ['frontend', 'backend', 'database', 'devops', 'architecture'];

@Component({
  selector: 'app-tech-stack',
  imports: [SectionHeading, Reveal],
  templateUrl: './tech-stack.html',
  styleUrl: './tech-stack.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TechStack {
  protected readonly i18n = inject(LanguageService);

  protected readonly groups = CATEGORIES.map((category) => ({
    category,
    items: TECHNOLOGIES.filter((t) => t.category === category),
  }));
}
