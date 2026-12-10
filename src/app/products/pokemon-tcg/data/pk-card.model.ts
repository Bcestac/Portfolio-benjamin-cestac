export type Supertype = 'POKEMON' | 'TRAINER' | 'ENERGY';

export interface PkAttack {
  readonly name: string;
  readonly cost: readonly string[];
  readonly damage: string;
  readonly text: string;
}

export interface PkAbility {
  readonly name: string;
  readonly text: string;
}

export interface PkWeakness {
  readonly type: string;
  readonly value: string;
}

export interface PkCard {
  readonly id: string;
  readonly name: string;
  readonly supertype: Supertype;
  readonly subtypes: readonly string[];
  readonly hp: number | null;
  readonly types: readonly string[];
  readonly evolvesFrom: string | null;
  readonly attacks: readonly PkAttack[];
  readonly abilities: readonly PkAbility[];
  readonly weaknesses: readonly PkWeakness[];
  readonly retreatCost: readonly string[];
  readonly rarity: string | null;
  readonly image: string | null;
  readonly imageLarge: string | null;
  readonly basicPokemon: boolean;
  readonly basicEnergy: boolean;
  readonly aceSpec: boolean;
}
