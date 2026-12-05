import { describe, expect, it } from 'vitest';
import { formatJson } from '../src/format/json.ts';
import { formatMarkdown } from '../src/format/markdown.ts';
import { buildReport, type Report } from '../src/report.ts';
import type { Effect } from '../src/effect.ts';

function makeEffect(
  deps: string[] | null,
  hasCleanup: boolean,
  raw = 'useEffect(() => {})'
): Effect {
  return {
    file: './src/A.tsx',
    component: 'A',
    hook: 'useEffect',
    startLine: 3,
    endLine: 5,
    body: '',
    raw,
    deps,
    hasCleanup,
  };
}

function makeReport(effects: Effect[], extra: Partial<Report> = {}): Report {
  const built = buildReport(
    {
      scannedAt: '2026-12-05T10:00:00.000Z',
      command: 'efkt src',
      root: 'src',
      totalFiles: 4,
      truncatedFileCount: 0,
      effects,
      unresolved: [],
      skipped: [],
    },
    { category: null, limit: null }
  );
  return { ...built, ...extra };
}

describe('formatJson', () => {
  it('round-trips and ends with one newline', () => {
    const value = makeReport([makeEffect(null, false)]);
    const text = formatJson(value);
    expect(JSON.parse(text)).toEqual(value);
    expect(text.endsWith('}\n')).toBe(true);
  });
});

describe('formatMarkdown', () => {
  it('opens with the title, summary, and health', () => {
    const text = formatMarkdown(
      makeReport([makeEffect(null, false)], { totalEffects: 12, shownEffectCount: 5 })
    );
    expect(text).toContain('# efkt results: src');
    expect(text).toContain('> `efkt src` · December 5, 2026 · 4 files · 12 effects (5 shown)');
    expect(text).toContain('Health: 🔴 Critical · 1 untracked.plain effect found');
  });

  it('omits the shown count when nothing is filtered', () => {
    expect(formatMarkdown(makeReport([makeEffect([], true)]))).toContain('· 4 files · 1 effect\n');
  });

  it('uses singular nouns for one', () => {
    expect(formatMarkdown(makeReport([makeEffect([], true)], { totalFiles: 1 }))).toContain(
      '· 1 file · 1 effect\n'
    );
  });

  it('adds unresolved and skipped counts when nonzero', () => {
    const text = formatMarkdown(
      makeReport([], {
        unresolvedEffects: [
          {
            file: './B.tsx',
            component: null,
            hook: 'useLayoutEffect',
            startLine: 7,
            endLine: 7,
            raw: 'useLayoutEffect(fn)',
            deps: null,
          },
        ],
        skippedFiles: [{ file: './C.tsx', reason: 'Unexpected token' }],
      })
    );
    expect(text).toContain('· 0 effects · 1 unresolved · 1 skipped');
    expect(text).toContain('## Unresolved effects');
    expect(text).toContain('#### ./B.tsx:7 (useLayoutEffect)');
    expect(text).toContain('useLayoutEffect(fn)');
    expect(text).toContain('## Skipped files');
    expect(text).toContain('- ./C.tsx: Unexpected token');
  });

  it('leaves out the unresolved and skipped sections when empty', () => {
    const text = formatMarkdown(makeReport([]));
    expect(text).not.toContain('## Unresolved effects');
    expect(text).not.toContain('## Skipped files');
  });

  it('shows the distribution with every risk label and the total', () => {
    const text = formatMarkdown(makeReport([makeEffect(null, false), makeEffect([], true)]));
    for (const risk of ['🔴 High', '🟠 Medium', '🟡 Medium', '🟢 Low', '🟡 Low']) {
      expect(text).toContain(risk);
    }
    expect(text).toContain('| untracked.plain | 1 | 🔴 High |');
    expect(text).toContain('| **Total** | **2** | |');
    expect(text).toContain('## Legend');
  });

  it('numbers only the groups and subgroups that have effects', () => {
    const text = formatMarkdown(makeReport([makeEffect(['a'], true), makeEffect([], false)]));
    expect(text).toContain('## 1. reactive');
    expect(text).toContain('### 1.1 cleanup');
    expect(text).toContain('#### 1.1.1 ./src/A.tsx');
    expect(text).toContain('## 2. once');
    expect(text).toContain('### 2.1 plain');
    expect(text).not.toContain('untracked\n');
  });

  it('dedents raw code to two-space steps', () => {
    const raw = 'useEffect(() => {\n        run();\n            nested();\n    }, [])';
    const text = formatMarkdown(makeReport([makeEffect([], false, raw)]));
    expect(text).toContain('```tsx\nuseEffect(() => {\n  run();\n    nested();\n}, [])\n```');
  });

  it('ends with exactly one newline', () => {
    const text = formatMarkdown(makeReport([makeEffect([], false)]));
    expect(text.endsWith('```\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
  });
});
