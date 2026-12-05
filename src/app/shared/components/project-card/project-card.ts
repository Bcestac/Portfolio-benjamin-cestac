import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ArrowUpRight, ChevronDown, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../../core/services/language.service';
import { Project } from '../../../core/models/project.model';
import { TECHNOLOGIES } from '../../../data/technologies.data';
import { TechBadge } from '../tech-badge/tech-badge';

/** Editorial project block with an expandable detail panel. */
@Component({
  selector: 'app-project-card',
  imports: [LucideAngularModule, TechBadge],
  templateUrl: './project-card.html',
  styleUrl: './project-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectCard {
  protected readonly i18n = inject(LanguageService);

  readonly project = input.required<Project>();
  readonly reverse = input(false);

  protected readonly expanded = signal(false);
  protected readonly icons = { ArrowUpRight, ChevronDown };

  protected readonly key = computed(() => `projects.items.${this.project().id}`);
  protected readonly detailsId = computed(() => `details-${this.project().id}`);
  protected readonly techNames = computed(() =>
    this.project().technologies.map((id) => TECHNOLOGIES.find((t) => t.id === id)?.name ?? id),
  );

  protected toggle(): void {
    this.expanded.update((v) => !v);
  }
}
