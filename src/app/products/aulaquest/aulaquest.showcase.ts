import { ProjectShowcaseConfig } from '../../showcase/models/showcase.model';

/**
 * Gamified Learning Platform showcase: only the distinctive screens (solving, correction, result).
 * Catalog, challenge detail and creation are intentionally left out.
 */
export const AULAQUEST_SHOWCASE: ProjectShowcaseConfig = {
  id: 'learning-platform',
  i18nKey: 'projects.items.learning-platform',
  productName: 'Aulaquest',
  viewport: { width: 960, height: 620 },
  stages: [
    { id: 'attempt', load: () => import('./scenes/challenge-attempt-demo/challenge-attempt-demo').then((m) => m.ChallengeAttemptDemo) },
    { id: 'correction', load: () => import('./scenes/challenge-correction-demo/challenge-correction-demo').then((m) => m.ChallengeCorrectionDemo) },
    { id: 'result', load: () => import('./scenes/challenge-result-demo/challenge-result-demo').then((m) => m.ChallengeResultDemo) },
  ],
};
