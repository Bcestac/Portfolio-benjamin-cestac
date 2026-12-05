import { ChangeDetectionStrategy, Component, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { startWith } from 'rxjs';
import { LanguageService } from '../../../../core/services/language.service';
import { PkCard, Supertype } from '../../data/pk-card.model';
import { PokemonCatalogService } from '../../data/pokemon-catalog.service';
import { DECK_SIZE, DRAFT_DECK, MAX_ACE_SPEC, MAX_COPIES } from '../../mock/pokemon.mock';
import { PkFrame } from '../../ui/pk-frame/pk-frame';

type Filter = 'ALL' | Supertype;
const FILTERS: readonly Filter[] = ['ALL', 'POKEMON', 'TRAINER', 'ENERGY'];
const GROUPS: readonly Supertype[] = ['POKEMON', 'TRAINER', 'ENERGY'];
const PAGE = 24;

/**
 * Stage 1: the deck builder. Search the real XY1 catalog (public pokemontcg.io API), inspect a
 * card, and build a deck under the game's rules with a live validation panel.
 */
@Component({
  selector: 'app-deck-builder-demo',
  imports: [PkFrame, ReactiveFormsModule],
  templateUrl: './deck-builder-demo.html',
  styleUrl: './deck-builder-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeckBuilderDemo {
  protected readonly i18n = inject(LanguageService);
  protected readonly catalog = inject(PokemonCatalogService);
  protected readonly filters = FILTERS;
  protected readonly size = DECK_SIZE;
  protected readonly maxCopies = MAX_COPIES;

  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly name = new FormControl('Grass starter', { nonNullable: true });
  private readonly query = toSignal(this.search.valueChanges.pipe(startWith('')), { initialValue: '' });
  private readonly nameValue = toSignal(this.name.valueChanges.pipe(startWith(this.name.value)), { initialValue: this.name.value });

  protected readonly filter = signal<Filter>('ALL');
  protected readonly counts = signal<Record<string, number>>({});
  protected readonly inspected = signal<PkCard | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly saved = signal(false);
  protected readonly shown = signal(PAGE);
  /** Cards whose image failed to load (blocked or offline): they fall back to a name tile. */
  protected readonly failed = signal<ReadonlySet<string>>(new Set());
  private noticeTimer?: ReturnType<typeof setTimeout>;

  private readonly byId = computed(() => new Map(this.catalog.cards().map((c) => [c.id, c])));

  protected readonly results = computed(() => {
    const q = this.query().trim().toLowerCase();
    const f = this.filter();
    return this.catalog.cards().filter((c) => (f === 'ALL' || c.supertype === f) && (!q || c.name.toLowerCase().includes(q)));
  });
  protected readonly visible = computed(() => this.results().slice(0, this.shown()));

  private readonly entries = computed(() =>
    Object.entries(this.counts())
      .filter(([, n]) => n > 0)
      .map(([id, quantity]) => ({ card: this.byId().get(id)!, quantity }))
      .filter((e) => !!e.card),
  );
  protected readonly total = computed(() => this.entries().reduce((s, e) => s + e.quantity, 0));
  protected readonly progress = computed(() => Math.min(100, Math.round((this.total() / DECK_SIZE) * 100)));
  protected readonly groups = computed(() =>
    GROUPS.map((type) => {
      const cards = this.entries().filter((e) => e.card.supertype === type);
      return { type, cards, count: cards.reduce((s, e) => s + e.quantity, 0) };
    }),
  );

  private readonly aceCount = computed(() => this.entries().filter((e) => e.card.aceSpec).reduce((s, e) => s + e.quantity, 0));
  private readonly hasBasic = computed(() => this.entries().some((e) => e.card.basicPokemon));
  private readonly overCopies = computed(() => {
    const byName = new Map<string, number>();
    for (const e of this.entries()) if (!e.card.basicEnergy) byName.set(e.card.name, (byName.get(e.card.name) ?? 0) + e.quantity);
    return [...byName.values()].some((n) => n > MAX_COPIES);
  });

  protected readonly rules = computed(() => [
    { id: 'name', ok: this.nameValue().trim().length > 0, label: this.i18n.t('pk.deck.rule.name') },
    { id: 'total', ok: this.total() === DECK_SIZE, label: `${this.total()}/${DECK_SIZE}` },
    { id: 'basic', ok: this.hasBasic(), label: this.i18n.t('pk.deck.rule.basic') },
    { id: 'ace', ok: this.aceCount() <= MAX_ACE_SPEC, label: `${this.i18n.t('pk.deck.rule.ace')}: ${this.aceCount()}/${MAX_ACE_SPEC}` },
    { id: 'copies', ok: !this.overCopies(), label: this.i18n.t('pk.deck.rule.copies') },
  ]);
  protected readonly pending = computed(() => this.rules().filter((r) => !r.ok));
  protected readonly valid = computed(() => this.pending().length === 0);

  constructor() {
    this.catalog.load();
    // Seed the draft once the cards are known (by name, first match).
    effect(() => {
      if (!this.catalog.ready()) return;
      untracked(() => {
        if (Object.keys(this.counts()).length > 0) return;
        const draft: Record<string, number> = {};
        for (const [cardName, n] of Object.entries(DRAFT_DECK)) {
          const card = this.catalog.byName(cardName);
          if (card) draft[card.id] = n;
        }
        this.counts.set(draft);
      });
    });
    // New search or filter: back to the first page.
    effect(() => {
      this.query();
      this.filter();
      untracked(() => this.shown.set(PAGE));
    });
  }

  @HostListener('keydown.escape')
  protected closeInspector(): void {
    this.inspected.set(null);
  }

  protected imageFailed(id: string): void {
    this.failed.update((f) => new Set(f).add(id));
  }

  protected qty(card: PkCard): number {
    return this.counts()[card.id] ?? 0;
  }

  protected add(card: PkCard): void {
    this.saved.set(false);
    const sameName = this.entries().filter((e) => e.card.name === card.name).reduce((s, e) => s + e.quantity, 0);
    if (this.total() >= DECK_SIZE) return this.warn('max');
    if (!card.basicEnergy && sameName >= MAX_COPIES) return this.warn('copies');
    if (card.aceSpec && this.aceCount() >= MAX_ACE_SPEC) return this.warn('ace');
    this.counts.update((c) => ({ ...c, [card.id]: (c[card.id] ?? 0) + 1 }));
  }

  protected remove(card: PkCard): void {
    this.saved.set(false);
    this.counts.update((c) => ({ ...c, [card.id]: Math.max(0, (c[card.id] ?? 0) - 1) }));
  }

  protected save(): void {
    if (this.valid()) this.saved.set(true);
  }

  protected more(): void {
    this.shown.update((n) => n + PAGE);
  }

  protected retry(): void {
    this.catalog.status.set('idle');
    this.catalog.load();
  }

  private warn(kind: 'max' | 'copies' | 'ace'): void {
    clearTimeout(this.noticeTimer);
    this.notice.set(this.i18n.t('pk.deck.limit.' + kind));
    this.noticeTimer = setTimeout(() => this.notice.set(null), 2600);
  }
}
