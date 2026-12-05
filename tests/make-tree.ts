import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A fresh temp directory holding the given files (path → contents), optionally a Git repository. */
export async function makeTree(
  files: Record<string, string>,
  isGitRepository = false
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'efkt-'));
  if (isGitRepository) {
    execFileSync('git', ['init', '-q'], { cwd: root });
  }
  await Promise.all(
    Object.entries(files).map(async ([path, contents]) => {
      const full = join(root, path);
      await mkdir(dirname(full), { recursive: true });
      await writeFile(full, contents);
    })
  );
  return root;
}
