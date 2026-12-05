import { describe, expect, it } from 'vitest';
import { extractEffects } from '../src/extract.ts';

function hasCleanupIn(callback: string): boolean {
  const result = extractEffects(`useEffect(${callback});\n`, 'Comp.tsx', './Comp.tsx', {
    shouldStripComments: false,
  });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  const [effect] = result.effects;
  if (effect === undefined) {
    throw new Error('no effect found');
  }
  return effect.hasCleanup;
}

describe('hasCleanup, block body', () => {
  it.each([
    '() => { return () => off(); }',
    '() => { if (a) { return off; } }',
    '() => { if (a) return off; else if (b) return off; }',
    '() => { try { return off; } finally {} }',
    '() => { label: { return off; } }',
    '() => { for (;;) return off; }',
    '() => { switch (a) { case 1: return off; } }',
    'function () { return off; }',
  ])('finds a cleanup in %s', (callback) => {
    expect(hasCleanupIn(callback)).toBe(true);
  });

  it.each([
    '() => { return; }',
    '() => { return undefined; }',
    '() => { return null; }',
    '() => { return void 0; }',
    '() => { run(); }',
  ])('finds no cleanup in %s', (callback) => {
    expect(hasCleanupIn(callback)).toBe(false);
  });

  it.each([
    '() => { const f = () => { return 1; }; }',
    '() => { function f() { return 1; } }',
    '() => { class C { m() { return 1; } } }',
    '() => { const o = { m() { return 1; } }; }',
  ])('ignores a return inside a nested function or class: %s', (callback) => {
    expect(hasCleanupIn(callback)).toBe(false);
  });
});

describe('hasCleanup, concise body', () => {
  it.each([
    '() => subscribe(x)',
    '() => () => off()',
    '() => function () {}',
    '() => (subscribe(x))',
  ])('counts %s as a cleanup', (callback) => {
    expect(hasCleanupIn(callback)).toBe(true);
  });

  it.each(['() => (ref.current = x)', '() => void run()', '() => 1', '() => undefined'])(
    'counts %s as plain',
    (callback) => {
      expect(hasCleanupIn(callback)).toBe(false);
    }
  );
});
