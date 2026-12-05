import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { USAGE } from '../src/args.ts';
import { makeTree } from './make-tree.ts';

const BIN = new URL('../dist/efkt.js', import.meta.url).pathname;

type RunResult = { stdout: string; stderr: string; code: number };

/** Runs the built CLI with Node (not Bun): this is what proves the package needs no Bun. */
function runEfkt(args: readonly string[], cwd: string): RunResult {
  const result = spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8' });
  return { stdout: result.stdout, stderr: result.stderr, code: result.status ?? -1 };
}

describe('efkt, run by node', () => {
  it('starts with a node shebang', async () => {
    const text = await readFile(BIN, 'utf8');
    expect(text.split('\n')[0]).toBe('#!/usr/bin/env node');
  });

  it('prints the version', async () => {
    const packageJson = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8')
    );
    expect(runEfkt(['--version'], '.')).toEqual({
      stdout: `${packageJson.version}\n`,
      stderr: '',
      code: 0,
    });
  });

  it('prints help', () => {
    expect(runEfkt(['--help'], '.')).toEqual({ stdout: `${USAGE}\n`, stderr: '', code: 0 });
  });

  it('writes Markdown by default and JSON on request', async () => {
    const root = await makeTree({ 'A.tsx': 'function A() { useEffect(() => {}, []); }\n' });
    const markdown = runEfkt([], root);
    expect(markdown.code).toBe(0);
    expect(markdown.stdout.startsWith('# efkt results: ./')).toBe(true);
    const json = runEfkt(['--json'], root);
    expect(JSON.parse(json.stdout)).toMatchObject({ root: './', totalFiles: 1, totalEffects: 1 });
  });

  it('fails on a bad flag without writing a report', () => {
    const run = runEfkt(['--nope'], '.');
    expect(run.code).toBe(1);
    expect(run.stderr.startsWith('efkt: ')).toBe(true);
    expect(run.stdout).toBe('');
  });

  it('fails on a missing path', async () => {
    const run = runEfkt(['nope'], await makeTree({}));
    expect(run.code).toBe(1);
    expect(run.stderr).toBe('efkt: path does not exist: nope\n');
  });

  it('reports the good files and lists a broken one as skipped', async () => {
    const root = await makeTree({
      'A.tsx': 'function A() { useEffect(() => {}, []); }\n',
      'Broken.tsx': 'function (\n',
    });
    const run = runEfkt(['--json'], root);
    expect(run.code).toBe(0);
    const report = JSON.parse(run.stdout);
    expect(report.totalFiles).toBe(2);
    expect(report.effects.once.plain).toHaveLength(1);
    expect(report.skippedFiles).toEqual([{ file: './Broken.tsx', reason: expect.any(String) }]);
    expect(report.skippedFiles[0].reason).not.toBe('');
    expect(run.stderr).toContain('efkt: skipped ./Broken.tsx: ');
  });

  it('warns when there is nothing to scan', async () => {
    const run = runEfkt(['--json'], await makeTree({ 'notes.md': '' }));
    expect(run.code).toBe(0);
    expect(run.stderr).toBe('efkt: no JavaScript or TypeScript files found\n');
    expect(JSON.parse(run.stdout).totalFiles).toBe(0);
  });

  it('records the command as typed', async () => {
    const root = await makeTree({ 'src/A.tsx': '' });
    const run = runEfkt(['src', '--json', '--case', 'once.plain'], root);
    expect(JSON.parse(run.stdout)).toMatchObject({
      command: 'efkt src --json --case once.plain',
      root: 'src',
    });
  });

  it('scans one named file and shows its path from its folder', async () => {
    const root = await makeTree({ 'src/A.tsx': 'useEffect(() => {});\n' });
    const run = runEfkt(['src/A.tsx', '--json'], root);
    expect(JSON.parse(run.stdout).effects.untracked.plain[0].file).toBe('./A.tsx');
  });
});
