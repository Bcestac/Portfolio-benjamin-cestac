import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { ArrowUpRight, ChevronDown, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../../core/services/language.service';
import { Project } from '../../../core/models/project.model';
import { TECHNOLOGIES } from '../../../data/technologies.data';
import { TechBadge } from '../tech-badge/tech-badge';

/** Project card: what it solves, how it was built, the stack, and a toggle for the detail view. */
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
  /** True when the detail is an external showcase (the parent mounts it); otherwise details expand inline. */
  readonly showcase = input(false);
  readonly expanded = model(false);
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
