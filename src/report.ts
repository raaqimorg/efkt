import {
  CATEGORY_INFO,
  GROUPS,
  SUBGROUPS,
  classify,
  type Category,
  type Group,
  type Subgroup,
} from './categories.ts';
import type { Effect, SkippedFile, UnresolvedEffect } from './effect.ts';

export type Health = 'good' | 'warning' | 'critical';

type ByCategory<T> = Record<Group, Record<Subgroup, T>>;

export type Report = {
  scannedAt: string;
  command: string;
  root: string;
  totalFiles: number;
  truncatedFileCount: number;
  totalEffects: number;
  shownEffectCount: number;
  categoryCounts: ByCategory<number>;
  categoryDescriptions: ByCategory<string>;
  health: Health;
  healthReason: string;
  effects: ByCategory<Effect[]>;
  unresolvedEffects: UnresolvedEffect[];
  skippedFiles: SkippedFile[];
};

export type ReportInput = {
  scannedAt: string;
  command: string;
  root: string;
  totalFiles: number;
  truncatedFileCount: number;
  effects: Effect[];
  unresolved: UnresolvedEffect[];
  skipped: SkippedFile[];
};

export type ReportFilter = { category: Category | null; limit: number | null };

/** Every category in report order: untracked, reactive, once; plain before cleanup. */
const CATEGORY_ORDER: readonly Category[] = GROUPS.flatMap((group) =>
  SUBGROUPS.map((subgroup) => ({ group, subgroup }))
);

function makeByCategory<T>(valueFor: (category: Category) => T): ByCategory<T> {
  const entry = (group: Group): Record<Subgroup, T> => ({
    plain: valueFor({ group, subgroup: 'plain' }),
    cleanup: valueFor({ group, subgroup: 'cleanup' }),
  });
  return { untracked: entry('untracked'), reactive: entry('reactive'), once: entry('once') };
}

function formatEffectCount(count: number, category: Category): string {
  return `${count} ${category.group}.${category.subgroup} effect${count === 1 ? '' : 's'}`;
}

function healthOf(counts: ByCategory<number>): { health: Health; healthReason: string } {
  if (counts.untracked.plain > 0) {
    return {
      health: 'critical',
      healthReason: `${formatEffectCount(counts.untracked.plain, { group: 'untracked', subgroup: 'plain' })} found, reruns on every render with no cleanup.`,
    };
  }
  const risky: Category[] = [
    { group: 'untracked', subgroup: 'cleanup' },
    { group: 'reactive', subgroup: 'plain' },
    { group: 'once', subgroup: 'plain' },
  ];
  const found = risky
    .filter(({ group, subgroup }) => counts[group][subgroup] > 0)
    .map((category) => formatEffectCount(counts[category.group][category.subgroup], category));
  if (found.length > 0) {
    return { health: 'warning', healthReason: `${found.join(' and ')} found.` };
  }
  return {
    health: 'good',
    healthReason:
      'All effects use safe patterns (reactive.cleanup or once.cleanup) or no effects were found.',
  };
}

/**
 * Counts and health come from every effect found; `filter` narrows only the
 * listed effects, so `--case` and `--limit` never change the verdict.
 */
export function buildReport(input: ReportInput, filter: ReportFilter): Report {
  const all = makeByCategory<Effect[]>(() => []);
  for (const effect of input.effects) {
    const { group, subgroup } = classify(effect.deps, effect.hasCleanup);
    all[group][subgroup].push(effect);
  }
  const counts = makeByCategory(({ group, subgroup }) => all[group][subgroup].length);

  let remaining = filter.limit ?? Number.POSITIVE_INFINITY;
  const shown = makeByCategory<Effect[]>(() => []);
  for (const { group, subgroup } of CATEGORY_ORDER) {
    const isSelected =
      filter.category === null ||
      (filter.category.group === group && filter.category.subgroup === subgroup);
    if (isSelected) {
      shown[group][subgroup] = all[group][subgroup].slice(0, remaining);
      remaining -= shown[group][subgroup].length;
    }
  }

  return {
    scannedAt: input.scannedAt,
    command: input.command,
    root: input.root,
    totalFiles: input.totalFiles,
    truncatedFileCount: input.truncatedFileCount,
    totalEffects: input.effects.length,
    shownEffectCount: CATEGORY_ORDER.reduce(
      (sum, { group, subgroup }) => sum + shown[group][subgroup].length,
      0
    ),
    categoryCounts: counts,
    categoryDescriptions: makeByCategory(
      ({ group, subgroup }) => CATEGORY_INFO[group][subgroup].description
    ),
    ...healthOf(counts),
    effects: shown,
    unresolvedEffects: input.unresolved,
    skippedFiles: input.skipped,
  };
}
