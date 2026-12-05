import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Heart, LucideAngularModule } from 'lucide-angular';
import { AppreciationService } from '../../core/services/appreciation.service';
import { LanguageService } from '../../core/services/language.service';

/** Organic floating "appreciation" button: a living blob with a heart and a counter. */
@Component({
  selector: 'app-appreciation-button',
  imports: [LucideAngularModule],
  templateUrl: './appreciation-button.html',
  styleUrl: './appreciation-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppreciationButton {
  private readonly appreciation = inject(AppreciationService);
  protected readonly i18n = inject(LanguageService);
  protected readonly Heart = Heart;

  protected readonly liked = this.appreciation.liked;
  protected readonly count = this.appreciation.count;
  /** Drives the one-shot click animation (heart pop + ripple). */
  protected readonly popping = signal<'like' | 'unlike' | null>(null);

  protected readonly label = computed(() => `${this.i18n.t(this.liked() ? 'floating.like.remove' : 'floating.like.add')} (${this.count()})`);

  protected toggle(): void {
    this.popping.set(this.liked() ? 'unlike' : 'like');
    this.appreciation.toggle();
  }

  protected clearPop(): void {
    this.popping.set(null);
  }
}
