import { ProjectShowcaseConfig } from '../../showcase/models/showcase.model';

/** Pokémon Deck Builder showcase: the deck builder with live validation, the match, and real-time sync. */
export const POKEMON_SHOWCASE: ProjectShowcaseConfig = {
  id: 'pokemon-deck-builder',
  i18nKey: 'projects.items.pokemon-deck-builder',
  productName: 'Pokémon TCG',
  viewport: { width: 960, height: 760 },
  stages: [
    { id: 'deck', load: () => import('./scenes/deck-builder-demo/deck-builder-demo').then((m) => m.DeckBuilderDemo) },
    { id: 'match', load: () => import('./scenes/match-demo/match-demo').then((m) => m.MatchDemo) },
    { id: 'realtime', load: () => import('./scenes/realtime-demo/realtime-demo').then((m) => m.RealtimeDemo) },
  ],
};
