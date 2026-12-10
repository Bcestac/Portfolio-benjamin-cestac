import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup() {
    TestBed.configureTestingModule({
      imports: [ChallengeAttemptDemo],
      providers: [{ provide: LanguageService, useValue: createMockLanguageService() }],
    });
    const fixture = TestBed.createComponent(ChallengeAttemptDemo);
    fixture.detectChanges();
    return fixture;
  }

  it('opens a native modal <dialog>, focuses Cancel, traps Tab/Shift+Tab, and restores focus to Submit on Escape/cancel', () => {
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      writable: true,
      value: showModalSpy,
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      writable: true,
      value: closeSpy,
    });

    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const submitBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Submit',
    )!;

    submitBtn.focus();
    submitBtn.click();
    fixture.detectChanges();

    const dialog = root.querySelector<HTMLDialogElement>('dialog[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(showModalSpy).toHaveBeenCalledTimes(1);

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

    // Native dialog cancel event (Escape) closes modal and restores focus to the Submit trigger
    dialog!.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelector('dialog[role="alertdialog"]')).toBeNull();
    expect(document.activeElement).toBe(submitBtn);

    // Clicking the backdrop (dialog element itself) closes modal and restores focus
    submitBtn.click();
    fixture.detectChanges();
    const reopenedDialog = root.querySelector<HTMLDialogElement>('dialog[role="alertdialog"]')!;
    reopenedDialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(root.querySelector('dialog[role="alertdialog"]')).toBeNull();
    expect(document.activeElement).toBe(submitBtn);
  });

  it('closes the modal and moves focus to the replacement Reopen action after confirming submission', () => {
    const fixture = setup();
    const root = fixture.nativeElement as HTMLElement;
    const submitBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Submit',
    )!;

    submitBtn.focus();
    submitBtn.click();
    fixture.detectChanges();

    const confirmBtn = Array.from(
      root.querySelectorAll<HTMLButtonElement>('dialog[role="alertdialog"] button'),
    ).find((btn) => btn.textContent?.trim() === 'Confirm submission')!;

    confirmBtn.click();
    fixture.detectChanges();

    expect(root.querySelector('dialog[role="alertdialog"]')).toBeNull();
    const reopenBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Reopen (demo)',
    );
    expect(reopenBtn).toBeDefined();
    expect(document.activeElement).toBe(reopenBtn);
  });
});
