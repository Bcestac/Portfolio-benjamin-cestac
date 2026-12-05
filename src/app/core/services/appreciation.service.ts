import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';

const STORAGE_KEY = 'portfolio:liked';

/**
 * Integration point for a real reactions service. Provide an implementation through
 * APPRECIATION_BACKEND to get a shared counter; until then the reaction is local only.
 */
export interface AppreciationBackend {
  /** Total reactions, including this visitor's if they already reacted. */
  load(): Promise<number>;
  /** Registers or retracts this visitor's reaction and returns the new total. */
  react(liked: boolean): Promise<number>;
}

export const APPRECIATION_BACKEND = new InjectionToken<AppreciationBackend | null>('APPRECIATION_BACKEND', {
  providedIn: 'root',
  factory: () => null,
});

/**
 * Visitor reaction. Without a backend there is no global counter: the number shown is only
 * this visitor's own reaction (0 or 1), persisted in localStorage.
 */
@Injectable({ providedIn: 'root' })
export class AppreciationService {
  private readonly backend = inject(APPRECIATION_BACKEND);
  private readonly _liked = signal(this.read());
  private readonly _total = signal<number | null>(null);

  readonly liked = this._liked.asReadonly();
  readonly count = computed(() => this._total() ?? (this._liked() ? 1 : 0));

  constructor() {
    void this.backend?.load().then((n) => this._total.set(n)).catch(() => undefined);
  }

  toggle(): void {
    const next = !this._liked();
    const previousTotal = this._total();
    this._liked.set(next);
    this.write(next);
    if (previousTotal !== null) this._total.set(Math.max(0, previousTotal + (next ? 1 : -1)));

    this.backend?.react(next).then((n) => this._total.set(n)).catch(() => {
      // Backend unreachable: roll back so the UI never claims something that was not stored.
      this._liked.set(!next);
      this.write(!next);
      this._total.set(previousTotal);
    });
  }

  private read(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private write(liked: boolean): void {
    try {
      if (liked) localStorage.setItem(STORAGE_KEY, '1');
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable: the reaction simply won't persist */
    }
  }
}
