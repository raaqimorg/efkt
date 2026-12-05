import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { CATEGORY_INFO, GROUPS, SUBGROUPS } from '../src/categories.ts';
import { buildReport } from '../src/report.ts';

const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

describe('README', () => {
  it('lists every category with its risk', () => {
    for (const group of GROUPS) {
      for (const subgroup of SUBGROUPS) {
        expect(readme).toMatch(
          new RegExp(
            `\\| \`${group}\\.${subgroup}\` +\\|.*\\| ${CATEGORY_INFO[group][subgroup].risk} +\\|`,
            'u'
          )
        );
      }
    }
  });

  it('documents every top-level JSON field', () => {
    const report = buildReport(
      {
        scannedAt: '',
        command: '',
        root: '',
        totalFiles: 0,
        truncatedFileCount: 0,
        effects: [],
        unresolved: [],
        skipped: [],
      },
      { category: null, limit: null }
    );
    for (const key of Object.keys(report)) {
      expect(readme).toContain(`"${key}"`);
    }
  });
});
