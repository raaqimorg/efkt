import { visitorKeys, type Node } from 'oxc-parser';

/** Return `'skip'` to leave a node's children unvisited, `'descend'` to visit them. */
export type Visitor = (node: Node, ancestors: readonly Node[]) => 'skip' | 'descend';

function isNode(value: unknown): value is Node {
  return (
    typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
  );
}

function childrenOf(node: Node): Node[] {
  const children: Node[] = [];
  for (const key of visitorKeys[node.type] ?? []) {
    const value: unknown = Object.getOwnPropertyDescriptor(node, key)?.value;
    if (Array.isArray(value)) {
      children.push(...value.filter((item) => isNode(item)));
    } else if (isNode(value)) {
      children.push(value);
    }
  }
  return children;
}

/** Depth-first walk that hands each node its ancestors, nearest last. */
export function walk(root: Node, visit: Visitor): void {
  const ancestors: Node[] = [];
  const step = (node: Node): void => {
    if (visit(node, ancestors) === 'skip') {
      return;
    }
    ancestors.push(node);
    for (const child of childrenOf(node)) {
      step(child);
    }
    ancestors.pop();
  };
  step(root);
}
