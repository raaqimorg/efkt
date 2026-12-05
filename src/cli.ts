#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import packageJson from '../package.json' with { type: 'json' };
import { USAGE, parseCliArgs, type CliOptions } from './args.ts';
import { EfktError } from './errors.ts';
import { extractEffects } from './extract.ts';
import { findFiles, toDisplayPath, MAX_FILES } from './files.ts';
import { formatJson } from './format/json.ts';
import { formatMarkdown } from './format/markdown.ts';
import { buildReport } from './report.ts';
import type { Effect, SkippedFile, UnresolvedEffect } from './effect.ts';

function warn(message: string): void {
  process.stderr.write(`efkt: ${message}\n`);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function scan(options: CliOptions, argv: readonly string[]): Promise<string> {
  const found = await findFiles(options.path);
  if (found.truncatedCount > 0) {
    warn(
      `found ${found.files.length + found.truncatedCount} files, scanning the first ${MAX_FILES}; narrow the path to scan the rest`
    );
  }
  if (found.files.length === 0) {
    warn('no JavaScript or TypeScript files found');
  }

  const effects: Effect[] = [];
  const unresolved: UnresolvedEffect[] = [];
  const skipped: SkippedFile[] = [];
  const sources = await Promise.all(
    found.files.map((file) => readFile(file, 'utf8').catch((error: unknown) => error))
  );

  for (const [index, file] of found.files.entries()) {
    const display = toDisplayPath(found.root, file);
    const source = sources[index];
    const result =
      typeof source === 'string'
        ? extractEffects(source, file, display, {
            shouldStripComments: options.shouldStripComments,
          })
        : { ok: false as const, reason: `cannot read: ${messageOf(source)}` };
    if (result.ok) {
      effects.push(...result.effects);
      unresolved.push(...result.unresolved);
    } else {
      skipped.push({ file: display, reason: result.reason });
      warn(`skipped ${display}: ${result.reason}`);
    }
  }

  const report = buildReport(
    {
      scannedAt: new Date().toISOString(),
      command: ['efkt', ...argv].join(' '),
      root: options.path,
      totalFiles: found.files.length,
      truncatedFileCount: found.truncatedCount,
      effects,
      unresolved,
      skipped,
    },
    { category: options.category, limit: options.limit }
  );
  return options.format === 'json' ? formatJson(report) : formatMarkdown(report);
}

export async function main(argv: readonly string[]): Promise<number> {
  try {
    const parsed = parseCliArgs(argv);
    if (parsed.kind === 'help') {
      process.stdout.write(`${USAGE}\n`);
    } else if (parsed.kind === 'version') {
      process.stdout.write(`${packageJson.version}\n`);
    } else {
      process.stdout.write(await scan(parsed.options, argv));
    }
    return 0;
  } catch (error) {
    if (error instanceof EfktError) {
      warn(error.message);
    } else {
      warn(`unexpected error: ${messageOf(error)}`);
    }
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
