import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { LanguageService } from '../../../../core/services/language.service';
import { PokemonCatalogService } from '../../data/pokemon-catalog.service';
import { PkFrame } from '../../ui/pk-frame/pk-frame';

type Player = 'A' | 'B';
type Status = 'connected' | 'reconnecting' | 'lost';
type Action = 'attach' | 'attack' | 'pass';
interface Entry { readonly by: Player; readonly action: Action }

/**
 * Stage 3: real-time sync. Two clients receive every action the server publishes; one of them can
 * lose the connection, misses what happens meanwhile and recovers the full state on reconnect.
 */
@Component({
  selector: 'app-realtime-demo',
  imports: [PkFrame],
  templateUrl: './realtime-demo.html',
  styleUrl: './realtime-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RealtimeDemo {
  protected readonly i18n = inject(LanguageService);
  protected readonly catalog = inject(PokemonCatalogService);
  protected readonly mons: Record<Player, string> = { A: 'Chespin', B: 'Froakie' };
  protected readonly players: readonly Player[] = ['A', 'B'];
  protected readonly actions: readonly Action[] = ['attach', 'attack', 'pass'];
  protected readonly steps = ['connect', 'subscribe', 'publish', 'reload'] as const;

  protected readonly server = signal<Entry[]>([]);
  /** What each client has actually received (how many server entries). */
  protected readonly seen = signal<Record<Player, number>>({ A: 0, B: 0 });
  protected readonly status = signal<Record<Player, Status>>({ A: 'connected', B: 'connected' });
  protected readonly turn = signal<Player>('A');
  protected readonly recovered = signal(false);
  /** Bumps on every published action, to replay the packet animation. */
  protected readonly pulse = signal(0);
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly views = computed(() =>
    this.players.map((p) => ({
      player: p,
      status: this.status()[p],
      entries: this.server().slice(0, this.seen()[p]),
      behind: this.server().length - this.seen()[p],
    })),
  );

  constructor() {
    this.catalog.load();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected act(by: Player, action: Action): void {
    if (this.turn() !== by || this.status()[by] !== 'connected') return;
    this.recovered.set(false);
    this.server.update((s) => [...s, { by, action }]);
    this.pulse.update((n) => n + 1);
    // The server publishes to every connected client.
    this.seen.update((seen) => {
      const next = { ...seen };
      for (const p of this.players) if (this.status()[p] === 'connected') next[p] = this.server().length;
      return next;
    });
    if (action === 'pass' || action === 'attack') this.turn.set(by === 'A' ? 'B' : 'A');
  }

  protected image(p: Player): string | null {
    return this.catalog.imageOf(this.mons[p]);
  }

  protected drop(p: Player): void {
    this.status.update((s) => ({ ...s, [p]: 'reconnecting' }));
  }

  protected lose(p: Player): void {
    this.status.update((s) => ({ ...s, [p]: 'lost' }));
  }

  protected reconnect(p: Player): void {
    this.status.update((s) => ({ ...s, [p]: 'reconnecting' }));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.status.update((s) => ({ ...s, [p]: 'connected' }));
      this.seen.update((seen) => ({ ...seen, [p]: this.server().length }));
      this.recovered.set(true);
    }, 1100);
  }

  protected reset(): void {
    clearTimeout(this.timer);
    this.server.set([]);
    this.seen.set({ A: 0, B: 0 });
    this.status.set({ A: 'connected', B: 'connected' });
    this.turn.set('A');
    this.recovered.set(false);
  }

  /** Same wording the game uses: "You" for the viewer's own actions, "Rival" for the other's. */
  protected who(viewer: Player, e: Entry): string {
    return this.i18n.t(e.by === viewer ? 'pk.rt.you' : 'pk.rt.rival');
  }
}
