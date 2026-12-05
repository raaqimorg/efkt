import { describe, expect, it } from 'vitest';
import { buildReport, type ReportInput } from '../src/report.ts';
import type { Effect, SkippedFile, UnresolvedEffect } from '../src/effect.ts';

function makeEffect(deps: string[] | null, hasCleanup: boolean, file = './A.tsx'): Effect {
  return {
    file,
    component: 'A',
    hook: 'useEffect',
    startLine: 1,
    endLine: 1,
    body: '',
    raw: 'useEffect(() => {})',
    deps,
    hasCleanup,
  };
}

const UNTRACKED_PLAIN = makeEffect(null, false);
const UNTRACKED_CLEANUP = makeEffect(null, true);
const REACTIVE_PLAIN = makeEffect(['a'], false);
const REACTIVE_CLEANUP = makeEffect(['a'], true);
const ONCE_PLAIN = makeEffect([], false);
const ONCE_CLEANUP = makeEffect([], true);

function makeInput(effects: Effect[], extra: Partial<ReportInput> = {}): ReportInput {
  return {
    scannedAt: '2026-12-05T00:00:00.000Z',
    command: 'efkt',
    root: './',
    totalFiles: 1,
    truncatedFileCount: 0,
    effects,
    unresolved: [],
    skipped: [],
    ...extra,
  };
}

const NO_FILTER = { category: null, limit: null };

describe('grouping and counts', () => {
  it('puts each effect in its category', () => {
    const report = buildReport(
      makeInput([REACTIVE_CLEANUP, UNTRACKED_PLAIN, ONCE_CLEANUP]),
      NO_FILTER
    );
    expect(report.effects.untracked.plain).toEqual([UNTRACKED_PLAIN]);
    expect(report.effects.reactive.cleanup).toEqual([REACTIVE_CLEANUP]);
    expect(report.effects.once.cleanup).toEqual([ONCE_CLEANUP]);
    expect(report.effects.once.plain).toEqual([]);
    expect(report.categoryCounts.untracked.plain).toBe(1);
    expect(report.totalEffects).toBe(3);
    expect(report.shownEffectCount).toBe(3);
  });

  it('orders keys as the Report type does', () => {
    expect(Object.keys(buildReport(makeInput([]), NO_FILTER))).toEqual([
      'scannedAt',
      'command',
      'root',
      'totalFiles',
      'truncatedFileCount',
      'totalEffects',
      'shownEffectCount',
      'categoryCounts',
      'categoryDescriptions',
      'health',
      'healthReason',
      'effects',
      'unresolvedEffects',
      'skippedFiles',
    ]);
  });
});

describe('health', () => {
  it('is critical with any untracked.plain effect', () => {
    const report = buildReport(makeInput([UNTRACKED_PLAIN]), NO_FILTER);
    expect(report.health).toBe('critical');
    expect(report.healthReason).toBe(
      '1 untracked.plain effect found, reruns on every render with no cleanup.'
    );
    expect(buildReport(makeInput([UNTRACKED_PLAIN, UNTRACKED_PLAIN]), NO_FILTER).healthReason).toBe(
      '2 untracked.plain effects found, reruns on every render with no cleanup.'
    );
  });

  it('is a warning with risky but not critical effects, naming each', () => {
    const report = buildReport(
      makeInput([UNTRACKED_CLEANUP, REACTIVE_PLAIN, REACTIVE_PLAIN, ONCE_PLAIN]),
      NO_FILTER
    );
    expect(report.health).toBe('warning');
    expect(report.healthReason).toBe(
      '1 untracked.cleanup effect and 2 reactive.plain effects and 1 once.plain effect found.'
    );
  });

  it('is good with only safe effects or none', () => {
    const reason =
      'All effects use safe patterns (reactive.cleanup or once.cleanup) or no effects were found.';
    expect(buildReport(makeInput([REACTIVE_CLEANUP, ONCE_CLEANUP]), NO_FILTER)).toMatchObject({
      health: 'good',
      healthReason: reason,
    });
    expect(buildReport(makeInput([]), NO_FILTER).health).toBe('good');
  });
});

describe('--case and --limit', () => {
  it('narrow the lists but not the counts or health', () => {
    const report = buildReport(makeInput([UNTRACKED_PLAIN, ONCE_CLEANUP]), {
      category: { group: 'once', subgroup: 'cleanup' },
      limit: null,
    });
    expect(report.health).toBe('critical');
    expect(report.totalEffects).toBe(2);
    expect(report.categoryCounts.untracked.plain).toBe(1);
    expect(report.shownEffectCount).toBe(1);
    expect(report.effects.untracked.plain).toEqual([]);
    expect(report.effects.once.cleanup).toEqual([ONCE_CLEANUP]);
  });

  it('limit keeps the riskiest effects first', () => {
    const first = makeEffect(null, false, './1.tsx');
    const second = makeEffect(null, false, './2.tsx');
    const report = buildReport(
      makeInput([
        first,
        second,
        REACTIVE_PLAIN,
        makeEffect(['b'], false),
        ONCE_CLEANUP,
        ONCE_CLEANUP,
      ]),
      { category: null, limit: 3 }
    );
    expect(report.effects.untracked.plain).toEqual([first, second]);
    expect(report.effects.reactive.plain).toEqual([REACTIVE_PLAIN]);
    expect(report.effects.once.cleanup).toEqual([]);
    expect(report.shownEffectCount).toBe(3);
  });

  it('applies limit after case', () => {
    const report = buildReport(makeInput([UNTRACKED_PLAIN, ONCE_CLEANUP, ONCE_CLEANUP]), {
      category: { group: 'once', subgroup: 'cleanup' },
      limit: 1,
    });
    expect(report.effects.once.cleanup).toHaveLength(1);
    expect(report.shownEffectCount).toBe(1);
  });

  it('leave unresolved effects and skipped files alone, which also stay out of counts', () => {
    const unresolved: UnresolvedEffect[] = [
      {
        file: './A.tsx',
        component: null,
        hook: 'useEffect',
        startLine: 1,
        endLine: 1,
        raw: 'x',
        deps: null,
      },
    ];
    const skipped: SkippedFile[] = [{ file: './B.tsx', reason: 'bad' }];
    const report = buildReport(makeInput([ONCE_CLEANUP], { unresolved, skipped }), {
      category: { group: 'untracked', subgroup: 'plain' },
      limit: 1,
    });
    expect(report.unresolvedEffects).toEqual(unresolved);
    expect(report.skippedFiles).toEqual(skipped);
    expect(report.totalEffects).toBe(1);
    expect(report.health).toBe('good');
  });
});
