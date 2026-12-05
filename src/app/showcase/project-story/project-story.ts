import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';

/** Text that explains one stage: what it shows, my contributions and the technical decisions. */
@Component({
  selector: 'app-project-story',
  templateUrl: './project-story.html',
  styleUrl: './project-story.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectStory {
  protected readonly i18n = inject(LanguageService);

  /** i18n prefix of the stage, e.g. `projects.items.learning-platform.showcase.stages.result`. */
  readonly key = input.required<string>();
  readonly number = input.required<string>();
  readonly active = input(false);
  /** In stacked (mobile) mode the story is always fully visible. */
  readonly dimInactive = input(true);
}
