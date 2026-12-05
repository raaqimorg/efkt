# Code conventions

oxlint (`.oxlintrc.json`, with type-aware rules) and `tsc` (`tsconfig.json`, strict) enforce most of this; `bun run ci` fails if they are not followed. This doc says what they add up to, and covers what no lint can check.

## TypeScript

- **No `any`, no unsafe casts.** `no-explicit-any`, the `no-unsafe-*` rules, and `no-unsafe-type-assertion` are errors. Narrow `unknown` with a type guard instead (see `isNode` in `src/ast.ts`).
- **No non-null assertions.** Handle the `undefined` that `noUncheckedIndexedAccess` adds: a default (`?? 0`), an early return, or `.at()`.
- **Types, not interfaces.** `consistent-type-definitions` asks for `type`.
- **Named exports only.** `import/no-default-export` is an error, except in `vitest.config.ts`.
- **Strict booleans.** `strict-boolean-expressions` refuses truthiness checks on strings, numbers, and nullable values. Compare explicitly: `=== null`, `.length > 0`.
- **Pure core, thin edge.** Only `src/cli.ts` and `src/files.ts` touch the file system or the process. Everything else takes values and returns values, so tests call it directly.

## Errors and output

- An expected failure is an `EfktError` (`src/errors.ts`). The CLI prints its message after `efkt: ` and exits 1. Messages are lowercase sentence fragments: `path does not exist: src`, not `Error: Path does not exist.`
- A file that cannot be read or parsed is not an error. It goes in `skippedFiles`, with a warning on stderr.
- Every stderr line starts with `efkt: `. Reports go to stdout, and nothing else does. `no-console` is on; write to `process.stdout` and `process.stderr`.

## Comments

Code should explain itself through names and small functions. Write a comment only for a non-obvious _why_: a heuristic and its known misses (`hasCleanup` in `src/cleanup.ts`), or a rule that looks arbitrary without it (`PLAIN_JS_EXTENSIONS` in `src/extract.ts`). Never write a comment that only restates the line below it. An unusual decision that needs more than a line goes in [`docs/exceptions.md`](exceptions.md) instead, with a short pointer comment at the code.

## Writing

Applies to comments, `AGENTS.md`, `docs/`, the README, commit messages, and pull request descriptions:

- Short sentences. One idea each.
- Active voice, present tense: "efkt skips the file", not "the file is skipped" or "will skip".
- One word, one meaning. The README says "effect", "category", and "cleanup", and keeps them.
- A number is evidence, not decoration: "10,000 files", not "many files".
- No em-dashes. Use a period, a comma, or parentheses.
