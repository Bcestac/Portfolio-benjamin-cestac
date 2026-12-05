import { Injectable } from '@angular/core';

export interface ChallengeDraft {
  readonly title: string;
  readonly type: 'theoretical' | 'practical';
}

/** Stand-in for the authoring API: resolves locally after a short delay. No network, no real data. */
@Injectable()
export class ChallengeAuthoringMock {
  save(draft: ChallengeDraft): Promise<{ id: string; title: string }> {
    return new Promise((resolve) => setTimeout(() => resolve({ id: 'demo-challenge', title: draft.title }), 700));
  }
}

/** Sample XP per difficulty and technology catalog used by the demo. */
export const DIFFICULTIES = [
  { id: 'BASIC', xp: 100 },
  { id: 'MEDIUM', xp: 200 },
  { id: 'ADVANCED', xp: 300 },
] as const;

export const TECHNOLOGIES = ['Java', 'C#', 'SQL', 'JavaScript', 'TypeScript', 'Angular', 'H2'] as const;
