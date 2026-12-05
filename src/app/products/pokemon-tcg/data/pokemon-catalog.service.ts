import { Injectable, computed, signal } from '@angular/core';
import { PkCard, Supertype } from './pk-card.model';

/** Snapshot of the XY1 set as returned by the pokemontcg.io v2 API (the source the original backend uses). */
const SNAPSHOT = 'data/xy1-cards.json';

interface ApiCard {
  id: string; name: string; supertype: string; subtypes?: string[]; hp?: string; types?: string[]; evolvesFrom?: string;
  attacks?: { name: string; cost?: string[]; damage?: string; text?: string }[];
  abilities?: { name: string; text: string }[];
  weaknesses?: { type: string; value: string }[];
  retreatCost?: string[]; rarity?: string; images?: { small?: string; large?: string };
}

const SUPERTYPES: Record<string, Supertype> = { 'Pokémon': 'POKEMON', Trainer: 'TRAINER', Energy: 'ENERGY' };

function toCard(c: ApiCard): PkCard {
  const subtypes = c.subtypes ?? [];
  const supertype = SUPERTYPES[c.supertype] ?? 'TRAINER';
  return {
    id: c.id,
    name: c.name,
    supertype,
    subtypes,
    hp: c.hp ? Number(c.hp) : null,
    types: c.types ?? [],
    evolvesFrom: c.evolvesFrom ?? null,
    attacks: (c.attacks ?? []).map((a) => ({ name: a.name, cost: a.cost ?? [], damage: a.damage ?? '', text: a.text ?? '' })),
    abilities: c.abilities ?? [],
    weaknesses: c.weaknesses ?? [],
    retreatCost: c.retreatCost ?? [],
    rarity: c.rarity ?? null,
    image: c.images?.small ?? null,
    imageLarge: c.images?.large ?? null,
    basicPokemon: supertype === 'POKEMON' && subtypes.includes('Basic'),
    basicEnergy: supertype === 'ENERGY' && subtypes.includes('Basic'),
    aceSpec: subtypes.some((s) => s.toUpperCase() === 'ACE SPEC'),
  };
}

/** Text-only cards used when the public API cannot be reached, so the demo still works offline. */
const FALLBACK: readonly PkCard[] = (
  [
    ['Chespin', 'POKEMON', 'Basic'], ['Quilladin', 'POKEMON', 'Stage 1'], ['Chesnaught', 'POKEMON', 'Stage 2'],
    ['Fennekin', 'POKEMON', 'Basic'], ['Froakie', 'POKEMON', 'Basic'], ['Pikachu', 'POKEMON', 'Basic'],
    ['Professor Sycamore', 'TRAINER', 'Supporter'], ['Great Ball', 'TRAINER', 'Item'], ['Evosoda', 'TRAINER', 'Item'],
    ['Grass Energy', 'ENERGY', 'Basic'], ['Fire Energy', 'ENERGY', 'Basic'], ['Water Energy', 'ENERGY', 'Basic'],
  ] as const
).map(([name, supertype, subtype]) => ({
  id: `local-${name.toLowerCase().replace(/\s+/g, '-')}`, name, supertype, subtypes: [subtype], hp: null, types: [], evolvesFrom: null,
  attacks: [], abilities: [], weaknesses: [], retreatCost: [], rarity: null, image: null, imageLarge: null,
  basicPokemon: supertype === 'POKEMON' && subtype === 'Basic', basicEnergy: supertype === 'ENERGY', aceSpec: false,
}));

/**
 * Loads the XY1 set once from a same-origin snapshot of the pokemontcg.io API response (so the demo
 * never depends on that API being up; card images still come from its public CDN) and shares it between the demos. Falls back to a small text-only set on failure.
 */
@Injectable({ providedIn: 'root' })
export class PokemonCatalogService {
  readonly cards = signal<readonly PkCard[]>([]);
  readonly status = signal<'idle' | 'loading' | 'ready' | 'offline'>('idle');
  readonly ready = computed(() => this.status() === 'ready' || this.status() === 'offline');
  private inFlight = false;

  load(): void {
    if (this.inFlight || this.status() === 'ready') return;
    this.inFlight = true;
    this.status.set('loading');
    fetch(SNAPSHOT, { signal: AbortSignal.timeout(10000) })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: { data: ApiCard[] }) => {
        this.cards.set(json.data.map(toCard));
        this.status.set('ready');
      })
      .catch(() => {
        this.cards.set(FALLBACK);
        this.status.set('offline');
      })
      .finally(() => (this.inFlight = false));
  }

  byName(name: string): PkCard | undefined {
    return this.cards().find((c) => c.name === name);
  }

  imageOf(name: string): string | null {
    return this.byName(name)?.image ?? null;
  }
}
