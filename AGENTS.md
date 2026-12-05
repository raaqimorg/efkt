# efkt Agent Guidelines

efkt is a command-line tool that finds every `useEffect`, `useLayoutEffect`, and `useInsertionEffect` in a React codebase, sorts each by dependency array and cleanup, and writes a Markdown or JSON report. It ships as one npm package, `@raaqimorg/efkt`. Bun builds and tests it; users run it with Node.

## Layout

- `src/cli.ts`: the entry, and the only module that touches the process: arguments in, report out, exit code.
- `src/args.ts`: the options, read with Node's `util.parseArgs` in strict mode.
- `src/files.ts`: which files to scan (`globby`, `.gitignore`, the 10,000-file cap).
- `src/extract.ts`: one source string in, its effects out. Pure, no I/O. `src/ast.ts` walks the `oxc-parser` AST; `src/cleanup.ts` holds the cleanup rule; `src/comments.ts` strips comments by the ranges the parser reports.
- `src/categories.ts`: the six categories, their descriptions, and their risk labels. The single source for all three; `tests/readme.test.ts` checks the README against it.
- `src/report.ts`: counts, health, and the `--case` / `--limit` filters. Counts and health always cover every effect.
- `src/format/`: JSON and Markdown.
- `tests/`: Vitest, one file per module. `tests/cli.test.ts` runs the built `dist/efkt.js` with `node`, which proves the package needs no Bun.
- `scripts/check/`: the git guards for the commit email and forbidden terms, with Bun tests beside them.
- `.githooks/`: the hooks `bun install` turns on.
- `docs/`: [`code-conventions.md`](docs/code-conventions.md) and [`exceptions.md`](docs/exceptions.md).

## Commands

```bash
bun install            # also turns on the git hooks
bun run build          # build dist/efkt.js
node dist/efkt.js src  # run efkt on a folder
bun run ci             # the full gate: format, lint, types, build, tests, script tests
bun run test           # the unit tests (build first: the CLI tests use dist/)
bun run format         # format everything with oxfmt
```

## Hard rules

- Never publish to npm, push a tag, or push to `main` unless the user asks for that release in that request. Approval for one release does not carry over to the next.
- Never start subagents, workflows, or other multi-agent tooling unless the user asks in that request.
- efkt reads files and writes to stdout and stderr. It never writes a file, makes a network request, or runs code it scans.
- No em-dashes anywhere: code, docs, commits, or chat. Use a period, a comma, or parentheses.

## Keep it boring

- Write what an experienced TypeScript developer expects in any small CLI. Use `node:` modules, `oxc-parser`, and `globby`, and add a dependency only when they cannot do the job.
- Unusual code is a warning sign. Before you build it, say it is unusual and why, show the normal way, and wait for the user's decision.
- Read [`docs/exceptions.md`](docs/exceptions.md) before you build. Anything it does not list must be standard. When the user approves an unusual approach, add its entry there in the same change.

## Agent workflow

- Read [`docs/code-conventions.md`](docs/code-conventions.md) before you write or review code, docs, a commit message, or a pull request description.
- Commits: the hooks refuse any author, committer, or trailer email but `efkt.allowedEmail` ([`CONTRIBUTING.md`](.github/CONTRIBUTING.md#keeping-your-email-private)). Add no `Co-authored-by:` trailer.
- A change in behavior needs a test that fails without it.
- Run `bun run ci` before you call a change done, and report each failure from its output.
- Update `README.md` and this file in the same change as what they describe.
