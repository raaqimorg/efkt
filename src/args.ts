import { parseArgs } from 'node:util';
import { parseCategory, type Category } from './categories.ts';
import { EfktError } from './errors.ts';

export type CliOptions = {
  path: string;
  format: 'json' | 'md';
  limit: number | null;
  category: Category | null;
  shouldStripComments: boolean;
};

export type ParsedArgs =
  | { kind: 'help' }
  | { kind: 'version' }
  | { kind: 'run'; options: CliOptions };

export const USAGE = `Usage: efkt [path] [options]

Find every useEffect, useLayoutEffect, and useInsertionEffect under path
(default ./) and report them as Markdown or JSON.

CliOptions:
  --md                 Write Markdown (the default)
  --json               Write JSON
  --case <group.sub>   Show one category: untracked | reactive | once,
                       then plain | cleanup (e.g. reactive.plain)
  --limit <n>          Show at most n effects, riskiest first
  --strip-comments     Remove comments from the code shown
  --help               Show this help
  --version            Show the version`;

function parseLimit(text: string | undefined): number | null {
  if (text === undefined) {
    return null;
  }
  const limit = Number(text);
  if (!/^\d+$/u.test(text) || !Number.isSafeInteger(limit) || limit <= 0) {
    throw new EfktError(`invalid --limit value: ${text}`);
  }
  return limit;
}

function parseCase(text: string | undefined): Category | null {
  if (text === undefined) {
    return null;
  }
  const category = parseCategory(text);
  if (category === null) {
    throw new EfktError(`invalid --case value: ${text}`);
  }
  return category;
}

export function parseCliArgs(argv: readonly string[]): ParsedArgs {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      strict: true,
      allowPositionals: true,
      options: {
        md: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        case: { type: 'string' },
        limit: { type: 'string' },
        'strip-comments': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
        version: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    throw new EfktError(error instanceof Error ? error.message : String(error));
  }
  const { values, positionals } = parsed;

  if (values.help) {
    return { kind: 'help' };
  }
  if (values.version) {
    return { kind: 'version' };
  }
  if (values.json && values.md) {
    throw new EfktError('cannot use both --json and --md');
  }
  if (positionals.length > 1) {
    throw new EfktError(`expected one path, got ${positionals.length}: ${positionals.join(' ')}`);
  }

  return {
    kind: 'run',
    options: {
      path: positionals[0] ?? './',
      format: values.json ? 'json' : 'md',
      limit: parseLimit(values.limit),
      category: parseCase(values.case),
      shouldStripComments: values['strip-comments'],
    },
  };
}
