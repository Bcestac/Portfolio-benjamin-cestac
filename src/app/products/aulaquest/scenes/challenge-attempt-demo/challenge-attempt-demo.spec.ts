import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LanguageService } from '../../../../core/services/language.service';
import { ChallengeAttemptDemo } from './challenge-attempt-demo';

function createMockLanguageService() {
  const strings: Record<string, string> = {
    'aq.attempt.submit': 'Submit',
    'aq.attempt.again': 'Reopen (demo)',
    'aq.attempt.cancel': 'Cancel',
    'aq.attempt.confirm': 'Confirm submission',
  };
  return {
    lang: () => 'en' as const,
    t: (key: string) => strings[key] ?? key,
    list: () => [],
  };
}

describe('ChallengeAttemptDemo confirmation dialog', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [ChallengeAttemptDemo],
      providers: [{ provide: LanguageService, useValue: createMockLanguageService() }],
    });
    const fixture = TestBed.createComponent(ChallengeAttemptDemo);
    fixture.detectChanges();
    return fixture;
  }

  it('moves initial focus to Cancel, traps Tab/Shift+Tab inside dialog, and closes on Escape returning focus to Submit', () => {
    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const submitBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Submit',
    )!;

    submitBtn.focus();
    submitBtn.click();
    fixture.detectChanges();

    const dialog = root.querySelector<HTMLElement>('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');

    const dialogButtons = Array.from(dialog!.querySelectorAll<HTMLButtonElement>('button'));
    expect(dialogButtons).toHaveLength(2);
    const [cancelBtn, confirmBtn] = dialogButtons;

    // Initial focus lands on the safe action (Cancel), not the trigger or destructive Confirm button
    expect(document.activeElement).toBe(cancelBtn);

    // Tab moves from Cancel -> Confirm -> wraps back to Cancel (never escaping to the editor)
    dialog!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(confirmBtn);

    dialog!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(cancelBtn);

    // Shift+Tab wraps backwards from Cancel -> Confirm
    dialog!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(confirmBtn);

    // Escape cancels the dialog and restores focus to the Submit trigger button
    dialog!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    expect(document.activeElement).toBe(submitBtn);
  });

  it('moves focus to the replacement Reopen action after confirming submission', () => {
    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const submitBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Submit',
    )!;

    submitBtn.focus();
    submitBtn.click();
    fixture.detectChanges();

    const confirmBtn = Array.from(
      root.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button'),
    ).find((btn) => btn.textContent?.trim() === 'Confirm submission')!;

    confirmBtn.click();
    fixture.detectChanges();

    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    const reopenBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Reopen (demo)',
    );
    expect(reopenBtn).toBeDefined();
    expect(document.activeElement).toBe(reopenBtn);
  });
});
