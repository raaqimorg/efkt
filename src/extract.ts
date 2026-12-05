import { parseSync, type CallExpression, type Node } from 'oxc-parser';
import { walk } from './ast.ts';
import { hasCleanup, type EffectCallback } from './cleanup.ts';
import { stripComments } from './comments.ts';
import { HOOKS, type Effect, type Hook, type UnresolvedEffect } from './effect.ts';

export type ExtractOptions = { shouldStripComments: boolean };

export type ExtractResult =
  | { ok: true; effects: Effect[]; unresolved: UnresolvedEffect[] }
  | { ok: false; reason: string };

/** Plain JavaScript files in React projects often hold JSX, so parse them as JSX. */
const PLAIN_JS_EXTENSIONS = ['.js', '.mjs', '.cjs'];

function hookOf(call: CallExpression): Hook | null {
  const { callee } = call;
  let name: string | null = null;
  if (callee.type === 'Identifier') {
    name = callee.name;
  } else if (callee.type === 'MemberExpression' && !callee.computed) {
    name = callee.property.name;
  }
  return HOOKS.find((hook) => hook === name) ?? null;
}

function isInlineCallback(node: Node | undefined): node is EffectCallback {
  return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

function componentOf(ancestors: readonly Node[]): string | null {
  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    const node = ancestors[index];
    if (node?.type === 'FunctionDeclaration' && node.id !== null) {
      return node.id.name;
    }
    if (
      node?.type === 'VariableDeclarator' &&
      node.id.type === 'Identifier' &&
      (node.init?.type === 'ArrowFunctionExpression' || node.init?.type === 'FunctionExpression')
    ) {
      return node.id.name;
    }
  }
  return null;
}

/** Offsets where each line starts, so an offset maps to a 1-based line number. */
function lineStartsOf(source: string): number[] {
  const starts = [0];
  for (let index = source.indexOf('\n'); index !== -1; index = source.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }
  return starts;
}

function lineOf(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((starts[middle] ?? 0) <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low + 1;
}

export function extractEffects(
  source: string,
  filePath: string,
  displayPath: string,
  options: ExtractOptions
): ExtractResult {
  const isPlainJs = PLAIN_JS_EXTENSIONS.some((extension) => filePath.endsWith(extension));
  const parsed = parseSync(filePath, source, {
    preserveParens: false,
    ...(isPlainJs ? { lang: 'jsx' as const } : {}),
  });
  const [firstError] = parsed.errors;
  if (firstError !== undefined) {
    return { ok: false, reason: firstError.message };
  }

  const starts = lineStartsOf(source);
  const codeOf = (node: { start: number; end: number }): string =>
    options.shouldStripComments
      ? stripComments(source, node.start, node.end, parsed.comments)
      : source.slice(node.start, node.end);
  const effects: Effect[] = [];
  const unresolved: UnresolvedEffect[] = [];

  walk(parsed.program, (node, ancestors) => {
    if (node.type !== 'CallExpression') {
      return 'descend';
    }
    const hook = hookOf(node);
    const [callback, depsArgument] = node.arguments;
    if (hook === null || callback === undefined) {
      return 'descend';
    }
    const base = {
      file: displayPath,
      component: componentOf(ancestors),
      hook,
      startLine: lineOf(starts, node.start),
      endLine: lineOf(starts, node.end),
      raw: codeOf(node),
      deps:
        depsArgument?.type === 'ArrayExpression'
          ? depsArgument.elements.map((element) => (element === null ? '' : codeOf(element)))
          : null,
    };
    if (!isInlineCallback(callback)) {
      unresolved.push(base);
      return 'descend';
    }
    effects.push({ ...base, body: bodyOf(callback, codeOf), hasCleanup: hasCleanup(callback) });
    return 'descend';
  });

  return { ok: true, effects, unresolved };
}

function bodyOf(
  callback: EffectCallback,
  codeOf: (range: { start: number; end: number }) => string
): string {
  const { body } = callback;
  if (body === null) {
    return '';
  }
  if (body.type !== 'BlockStatement') {
    return codeOf(body).trim();
  }
  const first = body.body[0];
  const last = body.body.at(-1);
  if (first === undefined || last === undefined) {
    return '';
  }
  return codeOf({ start: first.start, end: last.end }).trim();
}
