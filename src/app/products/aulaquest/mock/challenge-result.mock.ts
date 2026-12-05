/**
 * Sample data for the result screen demo. Invented for the portfolio: it follows the shape of a
 * practical-challenge correction (rubric dimensions, findings, run) but is not real student data.
 */
export type Severity = 'ERROR' | 'WARNING' | 'INFO';
export type DimensionId = 'correctness' | 'performance' | 'complexity' | 'style';

export interface RubricDimension {
  readonly id: DimensionId;
  readonly weight: number; // % of the grade
  readonly score: number; // 0-100 achievement
  readonly source: 'sandbox' | 'static';
  readonly minimum?: number;
  readonly color: string;
}

export interface ReviewFinding {
  readonly id: string;
  readonly severity: Severity;
  readonly dimension: DimensionId;
  readonly line: number;
}

export const MAX_XP = 200;
export const PASS_MARK = 60;
export const FILE_NAME = 'BracketChecker.java';

export const RUBRIC: readonly RubricDimension[] = [
  { id: 'correctness', weight: 50, score: 90, source: 'sandbox', minimum: 50, color: '#38bdf8' },
  { id: 'performance', weight: 20, score: 50, source: 'sandbox', color: '#a78bfa' },
  { id: 'complexity', weight: 15, score: 70, source: 'static', color: '#eab308' },
  { id: 'style', weight: 15, score: 80, source: 'static', color: '#10b981' },
];

export const FINDINGS: readonly ReviewFinding[] = [
  { id: 'npe', severity: 'ERROR', dimension: 'correctness', line: 8 },
  { id: 'quadratic', severity: 'WARNING', dimension: 'performance', line: 9 },
  { id: 'nesting', severity: 'WARNING', dimension: 'complexity', line: 8 },
  { id: 'alloc', severity: 'INFO', dimension: 'style', line: 7 },
  { id: 'javadoc', severity: 'INFO', dimension: 'style', line: 2 },
];

export const CODE: readonly string[] = [
  'public final class BracketChecker {',
  '    public boolean isBalanced(String input) {',
  '        String s = input;',
  '        boolean changed = true;',
  '        while (changed) {',
  '            changed = false;',
  '            for (String pair : new String[] {"()", "[]", "{}"}) {',
  '                if (s.contains(pair)) {',
  '                    s = s.replace(pair, "");',
  '                    changed = true;',
  '                }',
  '            }',
  '        }',
  '        return s.isEmpty();',
  '    }',
  '}',
];

export const RUN = { testsPassed: 18, testsTotal: 20, avgMs: 42, ramMb: 31, timeouts: 1, cyclomatic: 6, nesting: 3 } as const;
