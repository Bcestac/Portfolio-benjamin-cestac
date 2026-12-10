import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Language, LanguageService } from '../../../core/services/language.service';

@Component({
  selector: 'app-language-switch',
  templateUrl: './language-switch.html',
  styleUrl: './language-switch.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitch {
  protected readonly i18n = inject(LanguageService);

  protected select(lang: Language): void {
    void this.i18n.setLanguage(lang);
  }
}
