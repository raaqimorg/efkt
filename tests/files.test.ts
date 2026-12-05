import { chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EfktError } from '../src/errors.ts';
import { findFiles, toDisplayPath } from '../src/files.ts';
import { makeTree } from './make-tree.ts';

function toDisplayPaths(root: string, files: readonly string[]): string[] {
  return files.map((file) => toDisplayPath(root, file));
}

describe('findFiles', () => {
  it('finds every JavaScript and TypeScript extension and nothing else', async () => {
    const root = await makeTree({
      'a.js': '',
      'b.jsx': '',
      'c.ts': '',
      'd.tsx': '',
      'e.mjs': '',
      'f.cjs': '',
      'g.mts': '',
      'h.cts': '',
      'styles.css': '',
      'config.json': '',
    });
    const found = await findFiles(root);
    expect(toDisplayPaths(root, found.files)).toEqual([
      './a.js',
      './b.jsx',
      './c.ts',
      './d.tsx',
      './e.mjs',
      './f.cjs',
      './g.mts',
      './h.cts',
    ]);
    expect(found.root).toBe(root);
    expect(found.truncatedCount).toBe(0);
  });

  it('skips build and dependency folders at any depth', async () => {
    const skipped = ['node_modules', 'dist', 'build', 'out', 'coverage', '.next', '.turbo', '.git'];
    const tree: Record<string, string> = { 'src/App.tsx': '' };
    for (const folder of skipped) {
      tree[`${folder}/x.ts`] = '';
      tree[`src/deep/${folder}/y.ts`] = '';
    }
    const root = await makeTree(tree);
    expect(toDisplayPaths(root, (await findFiles(root)).files)).toEqual(['./src/App.tsx']);
  });

  it('applies a .gitignore in a subfolder to that subfolder', async () => {
    const root = await makeTree({
      'src/.gitignore': 'secret.ts\n',
      'src/secret.ts': '',
      'src/ok.ts': '',
      'secret.ts': '',
    });
    expect(toDisplayPaths(root, (await findFiles(root)).files)).toEqual([
      './secret.ts',
      './src/ok.ts',
    ]);
  });

  it('applies the repository root .gitignore when scanning a subfolder', async () => {
    const root = await makeTree(
      { '.gitignore': 'src/gen/\n', 'src/a.ts': '', 'src/gen/b.ts': '' },
      true
    );
    const src = join(root, 'src');
    expect(toDisplayPaths(src, (await findFiles(src)).files)).toEqual(['./a.ts']);
  });

  it('caps after ignore rules and sorting', async () => {
    const tree: Record<string, string> = {
      '.gitignore': 'ignored/\n',
      'c.ts': '',
      'a.ts': '',
      'b.ts': '',
    };
    for (let index = 0; index < 10; index += 1) {
      tree[`ignored/${index}.ts`] = '';
    }
    const root = await makeTree(tree);
    const found = await findFiles(root, 2);
    expect(toDisplayPaths(root, found.files)).toEqual(['./a.ts', './b.ts']);
    expect(found.truncatedCount).toBe(1);
  });

  it('scans a named file even when a .gitignore lists it', async () => {
    const root = await makeTree({ '.gitignore': 'App.tsx\n', 'App.tsx': '' }, true);
    const file = join(root, 'App.tsx');
    expect(await findFiles(file)).toEqual({ root, files: [file], truncatedCount: 0 });
  });

  it('fails on a missing path', async () => {
    await expect(findFiles('/no/such/efkt/path')).rejects.toThrow(
      new EfktError('path does not exist: /no/such/efkt/path')
    );
  });

  it.skipIf(process.getuid?.() === 0)('fails on an unreadable directory', async () => {
    const root = await makeTree({ 'ok.ts': '', 'locked/x.ts': '' });
    const locked = join(root, 'locked');
    await chmod(locked, 0o000);
    try {
      await expect(findFiles(root)).rejects.toThrow(/^cannot read /u);
      await expect(findFiles(root)).rejects.toBeInstanceOf(EfktError);
    } finally {
      await chmod(locked, 0o755);
    }
  });
});

describe('toDisplayPath', () => {
  it('prefixes ./ and uses forward slashes', () => {
    expect(toDisplayPath('/r', '/r/src/A.tsx')).toBe('./src/A.tsx');
  });
});
