import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ArrowUp, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../core/services/language.service';
import { ScrollService } from '../../core/services/scroll.service';
import { PROFILE } from '../../data/profile.data';

@Component({
  selector: 'app-footer',
  imports: [LucideAngularModule],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  private readonly scroll = inject(ScrollService);
  protected readonly i18n = inject(LanguageService);
  protected readonly name = PROFILE.name;
  protected readonly year = new Date().getFullYear();
  protected readonly ArrowUp = ArrowUp;

  protected toTop(): void {
    this.scroll.scrollTo(0);
  }
}
