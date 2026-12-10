import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { LanguageService } from '../../../../core/services/language.service';
import { PokemonCatalogService } from '../../data/pokemon-catalog.service';
import { PkFrame } from '../../ui/pk-frame/pk-frame';

interface Mon { readonly name: string; hp: number; readonly max: number; energy: number; readonly weak?: string }
type Turn = 'mine' | 'rival' | 'over';

// Pin Missile, as printed on Chespin: Grass, flip 4 coins, 10 damage per heads.
const ATTACK = { name: 'Pin Missile', cost: ['Grass'], coins: 4, perHead: 10 } as const;
const RIVAL_DAMAGE = 10;
const fresh = (): { me: Mon; bench: Mon[]; foe: Mon; foeBench: Mon[] } => ({
  me: { name: 'Chespin', hp: 60, max: 60, energy: 0 },
  bench: [{ name: 'Fennekin', hp: 50, max: 50, energy: 0 }],
  foe: { name: 'Froakie', hp: 50, max: 50, energy: 1, weak: 'Grass' },
  foeBench: [{ name: 'Pikachu', hp: 60, max: 60, energy: 1, weak: 'Fighting' }],
});

/**
 * Stage 2: a turn-based match with real cards. Attach energy, retreat, pass or attack (attacking
 * ends the turn); Pin Missile flips 4 coins and weakness doubles the damage. Everything is local.
 */
@Component({
  selector: 'app-match-demo',
  imports: [PkFrame],
  templateUrl: './match-demo.html',
  styleUrl: './match-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchDemo {
  protected readonly i18n = inject(LanguageService);
  protected readonly catalog = inject(PokemonCatalogService);
  protected readonly attack = ATTACK;

  private readonly start = fresh();
  protected readonly turnNumber = signal(1);
  protected readonly turn = signal<Turn>('mine');
  protected readonly active = signal<Mon>(this.start.me);
  protected readonly bench = signal<Mon[]>(this.start.bench);
  protected readonly foe = signal<Mon>(this.start.foe);
  protected readonly foeBench = signal<Mon[]>(this.start.foeBench);
  protected readonly prizes = signal(6);
  protected readonly handEnergy = signal(3);
  protected readonly attached = signal(false);
  protected readonly selected = signal(false);
  protected readonly coins = signal<{ flips: boolean[]; heads: number; damage: number; weak: boolean } | null>(null);
  protected readonly banner = signal<'mine' | 'rival' | null>(null);
  protected readonly log = signal<string[]>([]);
  protected readonly logOpen = signal(false);

  protected readonly myTurn = computed(() => this.turn() === 'mine');
  protected readonly canAttach = computed(() => this.myTurn() && !this.attached() && this.handEnergy() > 0);
  protected readonly canRetreat = computed(() => this.myTurn() && this.bench().length > 0 && this.active().energy >= 1);
  protected readonly payable = computed(() => this.myTurn() && this.active().energy >= ATTACK.cost.length);
  protected readonly won = computed(() => this.turn() === 'over');
  protected readonly energyList = computed(() => Array.from({ length: this.active().energy }, (_, i) => i));
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    this.catalog.load();
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  protected image(name: string): string | null {
    return this.catalog.imageOf(name);
  }

  protected hpLevel(m: Mon): 'high' | 'mid' | 'low' {
    const r = m.hp / m.max;
    return r > 0.5 ? 'high' : r > 0.25 ? 'mid' : 'low';
  }

  protected attach(): void {
    if (!this.canAttach()) return;
    this.active.update((m) => ({ ...m, energy: m.energy + 1 }));
    this.handEnergy.update((n) => n - 1);
    this.attached.set(true);
    this.push('attach');
  }

  protected retreat(): void {
    if (!this.canRetreat()) return;
    const [next, ...rest] = this.bench();
    const old = { ...this.active(), energy: this.active().energy - 1 };
    this.active.set(next);
    this.bench.set([...rest, old]);
    this.push('retreat');
  }

  protected pass(): void {
    if (!this.myTurn()) return;
    this.push('pass');
    this.endTurn();
  }

  protected confirm(): void {
    if (!this.payable() || !this.selected() || this.active().name !== 'Chespin') return;
    this.selected.set(false);
    this.push('attack');
    const flips = Array.from({ length: ATTACK.coins }, () => Math.random() < 0.5);
    const heads = flips.filter(Boolean).length;
    const weak = this.foe().weak === 'Grass';
    const damage = heads * ATTACK.perHead * (weak ? 2 : 1);
    this.coins.set({ flips, heads, damage, weak });
    this.later(() => {
      this.coins.set(null);
      this.deal(damage);
    }, 2300);
  }

  protected restart(): void {
    this.timers.forEach(clearTimeout);
    const s = fresh();
    this.turnNumber.set(1);
    this.turn.set('mine');
    this.active.set(s.me);
    this.bench.set(s.bench);
    this.foe.set(s.foe);
    this.foeBench.set(s.foeBench);
    this.prizes.set(6);
    this.handEnergy.set(3);
    this.attached.set(false);
    this.selected.set(false);
    this.coins.set(null);
    this.log.set([]);
  }

  private deal(damage: number): void {
    const hp = Math.max(0, this.foe().hp - damage);
    this.foe.update((m) => ({ ...m, hp }));
    if (hp > 0) return this.endTurn();
    this.prizes.update((p) => p - 1);
    this.push('prize');
    const [next, ...rest] = this.foeBench();
    if (!next) {
      this.turn.set('over');
      return;
    }
    this.foe.set(next);
    this.foeBench.set(rest);
    this.endTurn();
  }

  private endTurn(): void {
    this.turn.set('rival');
    this.banner.set('rival');
    this.later(() => this.banner.set(null), 1100);
    this.later(() => {
      this.active.update((m) => ({ ...m, hp: Math.max(0, m.hp - RIVAL_DAMAGE) }));
      this.push('rivalAttack');
      this.turnNumber.update((n) => n + 1);
      this.turn.set('mine');
      this.attached.set(false);
      if (this.handEnergy() === 0) this.handEnergy.set(1);
      this.banner.set('mine');
      this.later(() => this.banner.set(null), 1100);
    }, 1700);
  }

  private push(kind: string): void {
    this.log.update((l) => [...l, this.i18n.t('pk.match.log.' + kind)].slice(-30));
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(setTimeout(fn, ms));
  }
}
