import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChildren } from '@angular/core';
import { LanguageService } from '../../../../core/services/language.service';
import { AqFrame } from '../../ui/aq-frame/aq-frame';
import { CODE, FILE_NAME, FINDINGS, MAX_XP, PASS_MARK, RUBRIC, RUN, Severity } from '../../mock/challenge-result.mock';

type Tab = 'breakdown' | 'findings' | 'delivery';
const TABS: readonly Tab[] = ['breakdown', 'findings', 'delivery'];

/**
 * Stage 4: the result screen of a practical challenge: verdict and reasons, grade, XP earned with
 * its proportional split by rubric criterion, and the correction's findings and delivery review.
 * Rebuilt from the original screens; all data is local sample data.
 */
@Component({
  selector: 'app-challenge-result-demo',
  imports: [AqFrame],
  templateUrl: './challenge-result-demo.html',
  styleUrl: './challenge-result-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeResultDemo {
  protected readonly i18n = inject(LanguageService);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabBtn');

  protected readonly tabs = TABS;
  protected readonly severities: readonly Severity[] = ['ERROR', 'WARNING', 'INFO'];
  protected readonly code = CODE;
  protected readonly fileName = FILE_NAME;
  protected readonly run = RUN;
  protected readonly maxXp = MAX_XP;
  protected readonly passMark = PASS_MARK;
  protected readonly findings = FINDINGS;

  protected readonly tab = signal<Tab>('breakdown');
  protected readonly activeSegment = signal<string | null>(null);
  protected readonly openRow = signal<string | null>('correctness');
  protected readonly filter = signal<Severity | null>(null);
  protected readonly selectedFinding = signal<string | null>('npe');

  /** Each criterion's points and its proportional share of the XP. */
  protected readonly rows = computed(() =>
    RUBRIC.map((d) => {
      const points = (d.weight * d.score) / 100;
      return { ...d, points, xp: Math.round((MAX_XP * points) / 100) };
    }),
  );
  protected readonly grade = computed(() => this.rows().reduce((s, r) => s + r.points, 0));
  protected readonly totalXp = computed(() => this.rows().reduce((s, r) => s + r.xp, 0));
  protected readonly minimumsMet = computed(() => this.rows().every((r) => r.minimum === undefined || r.score >= r.minimum));
  protected readonly passed = computed(() => this.grade() > PASS_MARK && this.minimumsMet());
  protected readonly active = computed(() => this.rows().find((r) => r.id === this.activeSegment()) ?? null);

  protected readonly visibleFindings = computed(() => {
    const f = this.filter();
    return f ? FINDINGS.filter((x) => x.severity === f) : FINDINGS;
  });
  protected readonly selected = computed(() => FINDINGS.find((f) => f.id === this.selectedFinding()) ?? null);
  protected readonly codeLines = CODE.map((text, i) => ({ n: i + 1, text, marks: FINDINGS.filter((f) => f.line === i + 1) }));

  protected count(s: Severity): number {
    return FINDINGS.filter((f) => f.severity === s).length;
  }
  protected toggleFilter(s: Severity): void {
    this.filter.update((c) => (c === s ? null : s));
  }
  protected showInCode(id: string): void {
    this.selectedFinding.set(id);
    this.tab.set('delivery');
  }
  protected toggleRow(id: string): void {
    this.openRow.update((c) => (c === id ? null : id));
  }
  protected onTabKey(event: KeyboardEvent): void {
    const activeTab = (event.target as HTMLElement | null)
      ?.closest<HTMLElement>('[role="tab"]')
      ?.dataset['tab'] as Tab | undefined;
    const current = activeTab && TABS.includes(activeTab) ? activeTab : this.tab();
    const i = TABS.indexOf(current);

    let next: Tab | null = null;
    switch (event.key) {
      case 'ArrowRight':
        next = TABS[(i + 1) % TABS.length];
        break;
      case 'ArrowLeft':
        next = TABS[(i + TABS.length - 1) % TABS.length];
        break;
      case 'Home':
        next = TABS[0];
        break;
      case 'End':
        next = TABS[TABS.length - 1];
        break;
      default:
        return;
    }

    event.preventDefault();
    const targetId = `aq-r-tab-${next}`;
    const targetButton =
      this.tabButtons().find((ref) => ref.nativeElement.id === targetId)?.nativeElement ??
      (event.currentTarget as HTMLElement | null)?.querySelector<HTMLButtonElement>(`#${targetId}`) ??
      null;

    this.tab.set(next);
    targetButton?.focus();
  }
}
