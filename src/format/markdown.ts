import { CATEGORY_INFO, GROUPS, SUBGROUPS } from '../categories.ts';
import type { Health, Report } from '../report.ts';

const HEALTH_LABELS: Record<Health, string> = {
  good: '🟢 Good',
  warning: '🟡 Warning',
  critical: '🔴 Critical',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function gcd(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x;
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/**
 * Removes the indentation the call had in its file, and rescales deeper
 * indentation to two-space steps. The first line starts at the call itself,
 * so only the lines after it are measured.
 */
function dedent(code: string): string {
  const [first = '', ...tail] = code.split('\n');
  const nonBlankLines = tail.filter((line) => line.trim().length > 0);
  if (nonBlankLines.length === 0) {
    return code;
  }
  const shift = Math.min(...nonBlankLines.map((line) => indentOf(line)));
  const shifted = tail.map((line) => line.slice(Math.min(shift, indentOf(line))));
  const steps = shifted
    .filter((line) => line.trim().length > 0)
    .map((line) => indentOf(line))
    .filter((indent) => indent > 0);
  const unit = steps.length > 0 ? steps.reduce((a, b) => gcd(a, b)) : 0;
  const rescaled =
    unit > 2
      ? shifted.map((line) => '  '.repeat(Math.floor(indentOf(line) / unit)) + line.trimStart())
      : shifted;
  return [first, ...rescaled].join('\n');
}

function formatCount(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function formatSummary(report: Report): string {
  const effects = formatCount(report.totalEffects, 'effect');
  const parts = [
    `\`${report.command}\``,
    formatDate(report.scannedAt),
    formatCount(report.totalFiles, 'file'),
    report.shownEffectCount === report.totalEffects
      ? effects
      : `${effects} (${report.shownEffectCount} shown)`,
  ];
  if (report.unresolvedEffects.length > 0) {
    parts.push(`${report.unresolvedEffects.length} unresolved`);
  }
  if (report.skippedFiles.length > 0) {
    parts.push(`${report.skippedFiles.length} skipped`);
  }
  return `> ${parts.join(' · ')}`;
}

function formatCodeBlock(code: string): string[] {
  return ['```tsx', dedent(code), '```'];
}

function formatEffectSections(report: Report): string[] {
  const lines: string[] = [];
  let groupNumber = 0;
  for (const group of GROUPS) {
    const subgroups = SUBGROUPS.filter((subgroup) => report.effects[group][subgroup].length > 0);
    if (subgroups.length > 0) {
      groupNumber += 1;
      lines.push('', `## ${groupNumber}. ${group}`);
      for (const [subgroupIndex, subgroup] of subgroups.entries()) {
        lines.push('', `### ${groupNumber}.${subgroupIndex + 1} ${subgroup}`);
        for (const [index, effect] of report.effects[group][subgroup].entries()) {
          lines.push(
            '',
            `#### ${groupNumber}.${subgroupIndex + 1}.${index + 1} ${effect.file}`,
            '',
            ...formatCodeBlock(effect.raw)
          );
        }
      }
    }
  }
  return lines;
}

export function formatMarkdown(report: Report): string {
  const lines = [
    `# efkt results: ${report.root}`,
    '',
    formatSummary(report),
    '',
    `Health: ${HEALTH_LABELS[report.health]} · ${report.healthReason}`,
    '',
    '---',
    '',
    '## Distribution',
    '',
    '| Category | Count | Risk |',
    '|---|---:|---|',
    ...GROUPS.flatMap((group) =>
      SUBGROUPS.map(
        (subgroup) =>
          `| ${group}.${subgroup} | ${report.categoryCounts[group][subgroup]} | ${CATEGORY_INFO[group][subgroup].risk} |`
      )
    ),
    `| **Total** | **${report.totalEffects}** | |`,
    '',
    '---',
    '',
    '## Legend',
    '',
    ...GROUPS.flatMap((group) =>
      SUBGROUPS.map(
        (subgroup) => `- **${group}.${subgroup}**: ${CATEGORY_INFO[group][subgroup].description}`
      )
    ),
    '',
    '---',
    ...formatEffectSections(report),
  ];

  if (report.unresolvedEffects.length > 0) {
    lines.push('', '---', '', '## Unresolved effects');
    for (const effect of report.unresolvedEffects) {
      lines.push(
        '',
        `#### ${effect.file}:${effect.startLine} (${effect.hook})`,
        '',
        ...formatCodeBlock(effect.raw)
      );
    }
  }

  if (report.skippedFiles.length > 0) {
    lines.push('', '---', '', '## Skipped files', '');
    for (const skipped of report.skippedFiles) {
      lines.push(`- ${skipped.file}: ${skipped.reason}`);
    }
  }

  return `${lines.join('\n')}\n`;
}
