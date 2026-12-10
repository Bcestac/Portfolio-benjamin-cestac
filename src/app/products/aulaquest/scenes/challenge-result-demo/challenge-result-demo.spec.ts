import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LanguageService } from '../../../../core/services/language.service';
import { ChallengeResultDemo } from './challenge-result-demo';

function createMockLanguageService() {
  return {
    lang: () => 'en' as const,
    t: (key: string) => key,
    list: () => [],
  };
}

describe('ChallengeResultDemo tabs keyboard navigation', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [ChallengeResultDemo],
      providers: [{ provide: LanguageService, useValue: createMockLanguageService() }],
    });
    const fixture = TestBed.createComponent(ChallengeResultDemo);
    fixture.detectChanges();
    return fixture;
  }

  it('synchronizes focus, aria-selected, and tabindex with ArrowRight, ArrowLeft, and wrap-around', () => {
    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const breakdownTab = root.querySelector<HTMLButtonElement>('#aq-r-tab-breakdown')!;
    const findingsTab = root.querySelector<HTMLButtonElement>('#aq-r-tab-findings')!;
    const deliveryTab = root.querySelector<HTMLButtonElement>('#aq-r-tab-delivery')!;

    breakdownTab.focus();
    expect(document.activeElement).toBe(breakdownTab);
    expect(breakdownTab.getAttribute('aria-selected')).toBe('true');

    // ArrowRight: breakdown -> findings -> delivery -> wrap to breakdown
    breakdownTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(findingsTab);
    expect(findingsTab.getAttribute('aria-selected')).toBe('true');
    expect(findingsTab.getAttribute('tabindex')).toBe('0');
    expect(breakdownTab.getAttribute('aria-selected')).toBe('false');
    expect(breakdownTab.getAttribute('tabindex')).toBe('-1');

    findingsTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(deliveryTab);
    expect(deliveryTab.getAttribute('aria-selected')).toBe('true');

    deliveryTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(breakdownTab);
    expect(breakdownTab.getAttribute('aria-selected')).toBe('true');

    // ArrowLeft: breakdown -> wrap to delivery -> findings -> breakdown
    breakdownTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(deliveryTab);
    expect(deliveryTab.getAttribute('aria-selected')).toBe('true');

    deliveryTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(findingsTab);
    expect(findingsTab.getAttribute('aria-selected')).toBe('true');

    findingsTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(breakdownTab);
    expect(breakdownTab.getAttribute('aria-selected')).toBe('true');
  });
});
