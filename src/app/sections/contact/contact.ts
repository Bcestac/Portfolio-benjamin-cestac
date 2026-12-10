import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ArrowUpRight, Check, Copy, Github, Linkedin, LucideAngularModule, Mail } from 'lucide-angular';
import { LanguageService } from '../../core/services/language.service';
import { PROFILE } from '../../data/profile.data';
import { Reveal } from '../../shared/directives/reveal.directive';
import { ContactForm } from './contact-form/contact-form';

@Component({
  selector: 'app-contact',
  imports: [ContactForm, LucideAngularModule, Reveal],
  templateUrl: './contact.html',
  styleUrl: './contact.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Contact {
  protected readonly i18n = inject(LanguageService);
  protected readonly profile = PROFILE;
  protected readonly icons = { ArrowUpRight, Check, Copy, Github, Linkedin, Mail };
  protected readonly cvUrl = computed(() => PROFILE.cv[this.i18n.lang()]);
  protected readonly copied = signal(false);

  protected async copyEmail(): Promise<void> {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      /* clipboard unavailable: the mailto link still works */
    }
  }
}
