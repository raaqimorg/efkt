import type { ArrowFunctionExpression, Expression, Function as FunctionNode } from 'oxc-parser';
import { walk } from './ast.ts';

export type EffectCallback = ArrowFunctionExpression | FunctionNode;

const NESTED_SCOPE_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ClassDeclaration',
  'ClassExpression',
]);

const CONCISE_CLEANUP_TYPES = new Set([
  'ArrowFunctionExpression',
  'FunctionExpression',
  'CallExpression',
]);

function isEmptyReturnValue(argument: Expression | null): boolean {
  if (argument === null) {
    return true;
  }
  return (
    (argument.type === 'Identifier' && argument.name === 'undefined') ||
    (argument.type === 'Literal' && argument.value === null) ||
    (argument.type === 'UnaryExpression' && argument.operator === 'void')
  );
}

/**
 * Whether the effect callback returns something React would treat as a cleanup.
 * A concise body counts when it is a function or a call, since a call such as
 * `subscribe(x)` usually returns the unsubscribe function. See README, "Limits".
 */
export function hasCleanup(callback: EffectCallback): boolean {
  const { body } = callback;
  if (body === null) {
    return false;
  }
  if (body.type !== 'BlockStatement') {
    return CONCISE_CLEANUP_TYPES.has(body.type);
  }
  let found = false;
  walk(body, (node) => {
    if (found || NESTED_SCOPE_TYPES.has(node.type)) {
      return 'skip';
    }
    if (node.type === 'ReturnStatement' && !isEmptyReturnValue(node.argument)) {
      found = true;
    }
    return 'descend';
  });
  return found;
}
