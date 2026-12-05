import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { CapabilityService } from './core/services/capability.service';
import { LanguageService } from './core/services/language.service';
import { ScrollService } from './core/services/scroll.service';
import { FloatingControls } from './floating/floating-controls/floating-controls';
import { Footer } from './layout/footer/footer';
import { Navbar } from './layout/navbar/navbar';
import { RequestScene } from './scene/request-scene';
import { About } from './sections/about/about';
import { Contact } from './sections/contact/contact';
import { Intro } from './sections/intro/intro';
import { Projects } from './sections/projects/projects';
import { TechStack } from './sections/tech-stack/tech-stack';

@Component({
  selector: 'app-root',
  imports: [Navbar, Footer, FloatingControls, RequestScene, Intro, Projects, About, TechStack, Contact],
  templateUrl: './app.html',
  host: {
    '[class.horizontal-mode]': 'scroll.horizontal()',
    '[style.--journey]': 'scroll.horizontal() ? scroll.progress() : null',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly i18n = inject(LanguageService);
  protected readonly immersive = inject(CapabilityService).immersive;
  protected readonly scroll = inject(ScrollService);
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

  constructor() {
    afterNextRender(() => this.scroll.init(this.viewport().nativeElement, this.track().nativeElement));
  }
}
