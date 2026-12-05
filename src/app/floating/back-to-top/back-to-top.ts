import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ArrowLeft, ArrowUp, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../core/services/language.service';
import { ScrollService } from '../../core/services/scroll.service';

/** Smaller organic companion button: appears once the hero is left, hides again at the top. */
@Component({
  selector: 'app-back-to-top',
  imports: [LucideAngularModule],
  templateUrl: './back-to-top.html',
  styleUrl: './back-to-top.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackToTop {
  private readonly document = inject(DOCUMENT);
  protected readonly scroll = inject(ScrollService);
  protected readonly i18n = inject(LanguageService);
  protected readonly icon = computed(() => this.scroll.horizontal() ? ArrowLeft : ArrowUp);

  private readonly pastHero = signal(false);
  protected readonly visible = computed(() => this.scroll.horizontal()
    ? this.scroll.scrollX() > (this.document.defaultView?.innerWidth ?? 0) * 0.55
    : this.pastHero());

  constructor() {
    effect(() => {
      if (this.scroll.horizontal()) return;
      this.scroll.scrollY();
      const hero = this.document.getElementById('top');
      const vh = this.document.defaultView?.innerHeight ?? 0;
      if (!hero) return;
      // Visible once most of the hero has scrolled out of view.
      const next = hero.getBoundingClientRect().bottom < vh * 0.45;
      if (next !== this.pastHero()) this.pastHero.set(next);
    });
  }

  protected goTop(): void {
    if (this.scroll.horizontal()) {
      this.scroll.goToAnchor('#top');
      return;
    }
    this.scroll.scrollTo(0);
  }
}
