<h1 align="center">efkt</h1>

<p align="center">Find every <code>useEffect</code> in a React codebase, sort each one by risk, and report them as Markdown or JSON</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@raaqimorg/efkt"><img alt="npm" src="https://img.shields.io/npm/v/@raaqimorg/efkt"></a>
  <a href="https://github.com/raaqimorg/efkt/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/raaqimorg/efkt/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Code: MIT" src="https://img.shields.io/badge/code-MIT-blue.svg"></a>
</p>

efkt is a small command-line tool for auditing React effects. It reads every JavaScript and TypeScript file in a folder, finds each `useEffect`, `useLayoutEffect`, and `useInsertionEffect`, and sorts each effect by its dependency array and whether it returns a cleanup. The report fits a code audit, a pull request, or an LLM review. efkt reads files and writes to stdout. It writes no files, runs none of the code it reads, and sends nothing over the network.

## What it does

- **Sorts every effect into one of six categories.** The dependency array sets the group, the cleanup sets the subgroup, and each category carries a risk.
- **Rates the codebase.** One health rating, Critical, Warning, or Good, from the counts.
- **Shows the code.** Each effect comes with its file, its component or hook, its lines, and its body.
- **Writes Markdown or JSON.** Markdown to read or paste, JSON to pipe into `jq` or another tool.

## Install

You need [Node.js](https://nodejs.org) 22.12 or later.

```bash
npm install -g @raaqimorg/efkt
```

## Use it

```text
efkt [path] [options]

--md                 write Markdown (the default)
--json               write JSON
--case <group.sub>   show one category, such as reactive.plain
--limit <n>          show at most n effects, riskiest first
--strip-comments     remove comments from the code shown
--help               show the help
--version            show the version
```

`path` is a folder or one file, and defaults to `./`. `--case` and `--limit` narrow the effects shown. The counts and the health rating always cover every effect found.

```bash
# The riskiest effects, as JSON
efkt --json | jq '.effects.untracked.plain'

# A Markdown report for a pull request or an LLM
efkt src --strip-comments > effects.md

# Only effects that run on dependency changes and never clean up
efkt src --case reactive.plain

# The 25 riskiest effects in a large repository
efkt --limit 25
```

Exit codes: `0` when efkt writes a report, `1` for a bad option, a missing path, or a folder it cannot read. A file that fails to parse does not fail the run: efkt lists it under skipped files and warns on stderr.

## Categories

The group comes from the dependency array, and the subgroup from the cleanup.

| Category            | Dependency array | Cleanup | Risk      |
| ------------------- | ---------------- | ------- | --------- |
| `untracked.plain`   | none             | no      | 🔴 High   |
| `untracked.cleanup` | none             | yes     | 🟠 Medium |
| `reactive.plain`    | `[a, b]`         | no      | 🟡 Medium |
| `reactive.cleanup`  | `[a, b]`         | yes     | 🟢 Low    |
| `once.plain`        | `[]`             | no      | 🟡 Low    |
| `once.cleanup`      | `[]`             | yes     | 🟢 Low    |

The health rating follows from the counts:

- **Critical:** at least one `untracked.plain` effect. It reruns on every render and never cleans up.
- **Warning:** at least one `untracked.cleanup`, `reactive.plain`, or `once.plain` effect.
- **Good:** anything else, including no effects at all.

## JSON output

```json
{
  "scannedAt": "2026-12-05T10:00:00.000Z",
  "command": "efkt src --json",
  "root": "src",
  "totalFiles": 42,
  "truncatedFileCount": 0,
  "totalEffects": 17,
  "shownEffectCount": 17,
  "categoryCounts": { "untracked": { "plain": 1, "cleanup": 0 }, "reactive": { "...": 0 }, "once": { "...": 0 } },
  "categoryDescriptions": { "untracked": { "plain": "No dependency array, no cleanup. ..." } },
  "health": "critical",
  "healthReason": "1 untracked.plain effect found, reruns on every render with no cleanup.",
  "effects": {
    "untracked": { "plain": [], "cleanup": [] },
    "reactive": { "plain": [], "cleanup": [] },
    "once": { "plain": [], "cleanup": [] }
  },
  "unresolvedEffects": [],
  "skippedFiles": []
}
```

| Field                | What it holds                                                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `totalEffects`       | Every effect found                                                                                                                                                                                                                       |
| `shownEffectCount`   | The effects in `effects`, after `--case` and `--limit`                                                                                                                                                                                   |
| `truncatedFileCount` | The files left out by the 10,000-file cap                                                                                                                                                                                                |
| `effects`            | Each effect, with `file`, `component`, `hook`, `startLine`, `endLine`, `body`, `raw`, `deps`, and `hasCleanup`. `deps` is `null` when the call has no dependency array                                                                   |
| `unresolvedEffects`  | Effects whose callback is not written inline, such as `useEffect(handler, [id])`. efkt cannot tell whether they clean up, so they stay out of the categories, the counts, and the health rating. They have no `body` and no `hasCleanup` |
| `skippedFiles`       | The files efkt could not read or parse, each with a `file` and a `reason`                                                                                                                                                                |

## How it works

1. efkt finds files ending in `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, or `.cts`. It skips `node_modules`, `dist`, `build`, `out`, `coverage`, `.next`, `.turbo`, and `.git`, and follows `.gitignore` the way Git does, up to the repository root. A file you name directly is always scanned. It stops at 10,000 files and warns.
2. [oxc-parser](https://oxc.rs) parses each file. Plain `.js` files may hold JSX.
3. efkt finds each call to `useEffect`, `useLayoutEffect`, or `useInsertionEffect`, bare or as a member such as `React.useEffect`, reads its dependency array, and checks its callback for a cleanup.
4. It records the file, the enclosing component or hook, the lines, the code, and the dependencies, then writes the report.

| Path                                     | What it holds                                                 |
| ---------------------------------------- | ------------------------------------------------------------- |
| [`src/cli.ts`](src/cli.ts)               | The entry: reads the options, scans, writes the report        |
| [`src/args.ts`](src/args.ts)             | The options and the help text                                 |
| [`src/files.ts`](src/files.ts)           | Which files to scan                                           |
| [`src/extract.ts`](src/extract.ts)       | One source file in, its effects out                           |
| [`src/cleanup.ts`](src/cleanup.ts)       | The rule that decides whether an effect cleans up             |
| [`src/categories.ts`](src/categories.ts) | The six categories, their descriptions, and their risks       |
| [`src/report.ts`](src/report.ts)         | The counts, the health rating, and the `--case` and `--limit` |
| [`src/format/`](src/format)              | The Markdown and JSON writers                                 |
| [`scripts/check/`](scripts/check)        | The git guards for the commit email and forbidden terms       |

## Limits

- **Cleanup in a one-line arrow is a guess.** `useEffect(() => subscribe(x), [x])` returns whatever `subscribe` returns, so efkt counts a call or a function there as a cleanup. That also counts `() => console.log(x)` as a cleanup.
- **Names, not imports.** Any function called `useEffect` counts, wherever it comes from, because libraries often re-export React's hooks.
- **JSX comments leave braces.** `--strip-comments` turns `{/* note */}` into `{}`.

## Contributing

Report a wrong category or a missed effect with the [Bug report](https://github.com/raaqimorg/efkt/issues/new?template=bug-report.yml) form, and ask for an option, a category, or a field with the [Feature request](https://github.com/raaqimorg/efkt/issues/new?template=feature-request.yml) form. To change code:

1. Open an issue.
2. Fork the repo, and branch off `main`.
3. Run `bun install`, then `bun run ci`.
4. Open a pull request into `main`, with `Closes #<issue>` in its description.

[`CONTRIBUTING.md`](.github/CONTRIBUTING.md) gives the full steps. [`AGENTS.md`](AGENTS.md) gives the layout and the rules, written for AI agents and useful to anyone.

<details>
<summary><b>What <code>bun run ci</code> checks</b></summary>
<br>

It runs the format check (oxfmt), the lint (oxlint with type information), the type check (`tsc`), the build of `dist/efkt.js`, the unit tests (Vitest, with the CLI tests run under Node), and the script tests (Bun).

The pre-commit hook checks the commit identity, the forbidden terms, and the format. The pre-push hook runs the lint, the build, and the tests. GitHub Actions runs `bun run ci` and gitleaks on every push and pull request.

</details>

## Contact

[Raaqim](https://raaqim.org) maintains efkt. Raaqim builds Arabic and Islamic digital projects.

| For                                                             | Use                                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| A wrong category or a missed effect                             | The [Bug report](https://github.com/raaqimorg/efkt/issues/new?template=bug-report.yml) form           |
| A new option, category, or field                                | The [Feature request](https://github.com/raaqimorg/efkt/issues/new?template=feature-request.yml) form |
| A security report, kept private ([policy](.github/SECURITY.md)) | **Report a vulnerability** on the repository's Security tab                                           |
| Anything else                                                   | contact@raaqim.org                                                                                    |

## License

The code is [MIT](LICENSE). The code of conduct is in [`.github/CODE_OF_CONDUCT.md`](.github/CODE_OF_CONDUCT.md).
