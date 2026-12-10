import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { Download, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../core/services/language.service';
import { PROFILE } from '../../data/profile.data';
import { LanguageSwitch } from '../../shared/components/language-switch/language-switch';
import { ThemeSwitch } from '../../shared/components/theme-switch/theme-switch';

interface NavLink {
  readonly id: string;
  readonly labelKey: string;
}

@Component({
  selector: 'app-navbar',
  imports: [LanguageSwitch, ThemeSwitch, LucideAngularModule],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Navbar {
  private readonly document = inject(DOCUMENT);
  protected readonly i18n = inject(LanguageService);
  protected readonly logo = PROFILE.logo;
  protected readonly icons = { Download };
  protected readonly cvUrl = computed(() => PROFILE.cv[this.i18n.lang()]);

  protected readonly links: readonly NavLink[] = [
    { id: 'work', labelKey: 'nav.work' },
    { id: 'about', labelKey: 'nav.about' },
    { id: 'stack', labelKey: 'nav.stack' },
    { id: 'contact', labelKey: 'nav.contact' },
  ];

  protected readonly active = signal<string | null>(null);
  protected readonly menuOpen = signal(false);
  protected readonly scrolled = signal(false);

  constructor() {
    this.observeSections();
    this.trackScroll();

    // Lock page scroll while the mobile menu is open.
    effect(() => {
      this.document.body.style.overflow = this.menuOpen() ? 'hidden' : '';
    });
  }

  protected toggleMenu(): void {
    this.menuOpen.update((v) => !v);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  private observeSections(): void {
    const view = this.document.defaultView;
    if (!view || !('IntersectionObserver' in view)) return;

    // A section is "active" while it crosses a line ~40% down the viewport.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) this.active.set(entry.target.id);
          else if (this.active() === entry.target.id) this.active.set(null);
        }
      },
      { rootMargin: '-40% 0px -59% 0px' },
    );

    queueMicrotask(() => {
      for (const { id } of this.links) {
        const el = this.document.getElementById(id);
        if (el) observer.observe(el);
      }
    });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  private trackScroll(): void {
    const view = this.document.defaultView;
    if (!view) return;
    const update = () => this.scrolled.set(view.scrollY > 8);
    view.addEventListener('scroll', update, { passive: true });
    inject(DestroyRef).onDestroy(() => view.removeEventListener('scroll', update));
    update();
  }
}
