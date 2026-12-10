import { Type } from '@angular/core';

export interface ShowcaseStage {
  readonly id: string;
  /** Lazy-loads the scene component for this stage. */
  readonly load: () => Promise<Type<unknown>>;
}

export interface ProjectShowcaseConfig {
  readonly id: string;
  readonly i18nKey: string;
  readonly productName: string;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly stages: readonly ShowcaseStage[];
}
