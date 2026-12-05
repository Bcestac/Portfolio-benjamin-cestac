import { CODE, FILE_NAME } from './challenge-result.mock';

/** Sample files of the practical workspace (invented for the demo; same challenge as the result screen). */
export interface WorkspaceFile {
  readonly id: string;
  readonly name: string;
  readonly original: string;
}

export const WORKSPACE_FILES: readonly WorkspaceFile[] = [
  { id: 'main', name: FILE_NAME, original: CODE.join('\n') },
  {
    id: 'readme',
    name: 'README.md',
    original: '# Bracket checker\n\nImplement isBalanced(String input).\nIt returns true when every (), [] and {} is closed in order.',
  },
];


export type CorrectionState = 'evaluating' | 'completed' | 'noCompile' | 'error';
export const CORRECTION_STATES: readonly CorrectionState[] = ['evaluating', 'completed', 'noCompile', 'error'];
