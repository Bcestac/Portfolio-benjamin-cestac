import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';
import { SectionHeading } from '../../shared/components/section-heading/section-heading';
import { Reveal } from '../../shared/directives/reveal.directive';

@Component({
  selector: 'app-about',
  imports: [SectionHeading, Reveal],
  templateUrl: './about.html',
  styleUrl: './about.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class About {
  protected readonly i18n = inject(LanguageService);
  protected readonly facts = ['education', 'focus', 'interest', 'teamwork', 'learning', 'ai'] as const;
}
