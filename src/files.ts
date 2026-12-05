import { stat } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { globby } from 'globby';
import { EfktError } from './errors.ts';

export const MAX_FILES = 10_000;

const SOURCE_FILE_GLOB = '**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}';

const ALWAYS_IGNORED = [
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/out/**',
  '**/coverage/**',
  '**/.next/**',
  '**/.turbo/**',
  '**/.git/**',
];

export type FoundFiles = { root: string; files: string[]; truncatedCount: number };

function reasonOf(error: unknown): string {
  if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return error instanceof Error ? error.message : String(error);
}

function errorPath(error: unknown, fallback: string): string {
  if (error instanceof Error && 'path' in error && typeof error.path === 'string') {
    return error.path;
  }
  return fallback;
}

/**
 * The files to scan under `target`, absolute and sorted. A file target is
 * scanned as given, whatever `.gitignore` says.
 */
export async function findFiles(target: string, maxFiles = MAX_FILES): Promise<FoundFiles> {
  const absolute = resolve(target);
  const stats = await stat(absolute).catch(() => null);
  if (stats === null) {
    throw new EfktError(`path does not exist: ${target}`);
  }
  if (!stats.isDirectory()) {
    return { root: dirname(absolute), files: [absolute], truncatedCount: 0 };
  }

  let files: string[];
  try {
    files = await globby(SOURCE_FILE_GLOB, {
      cwd: absolute,
      absolute: true,
      gitignore: true,
      ignore: ALWAYS_IGNORED,
    });
  } catch (error) {
    throw new EfktError(`cannot read ${errorPath(error, absolute)}: ${reasonOf(error)}`);
  }

  files.sort((a, b) => {
    if (a === b) {
      return 0;
    }
    return a < b ? -1 : 1;
  });
  const truncatedCount = Math.max(0, files.length - maxFiles);
  return { root: absolute, files: files.slice(0, maxFiles), truncatedCount };
}

/** `./src/A.tsx`: relative to the scan root, with forward slashes. */
export function toDisplayPath(root: string, file: string): string {
  return `./${relative(root, file).split(sep).join('/')}`;
}
