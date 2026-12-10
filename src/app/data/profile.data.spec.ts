import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LanguageService } from '../core/services/language.service';
import { Navbar } from '../layout/navbar/navbar';
import { Contact } from '../sections/contact/contact';
import { PROFILE } from './profile.data';

describe('PROFILE CV configuration', () => {
  it('sets missing CV PDFs to null so no broken 404 links are exposed', () => {
    expect(PROFILE.cv.en).toBeNull();
    expect(PROFILE.cv.es).toBeNull();
  });

  it('hides CV download links in Navbar and Contact when CV URLs are null', () => {
    const lang = signal<'en' | 'es'>('en');
    TestBed.configureTestingModule({
      imports: [Navbar, Contact],
      providers: [
        {
          provide: LanguageService,
          useValue: {
            lang: lang.asReadonly(),
            languages: ['en', 'es'] as const,
            setLanguage: async (next: 'en' | 'es') => lang.set(next),
            t: (key: string) => key,
            list: () => [],
          },
        },
      ],
    });

    const navbarFixture = TestBed.createComponent(Navbar);
    navbarFixture.detectChanges();
    expect((navbarFixture.nativeElement as HTMLElement).querySelector('a[download]')).toBeNull();

    const contactFixture = TestBed.createComponent(Contact);
    contactFixture.detectChanges();
    expect((contactFixture.nativeElement as HTMLElement).querySelector('a[download]')).toBeNull();

    lang.set('es');
    navbarFixture.detectChanges();
    contactFixture.detectChanges();
    expect((navbarFixture.nativeElement as HTMLElement).querySelector('a[download]')).toBeNull();
    expect((contactFixture.nativeElement as HTMLElement).querySelector('a[download]')).toBeNull();
  });
});
