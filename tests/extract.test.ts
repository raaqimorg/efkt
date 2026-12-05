import { describe, expect, it } from 'vitest';
import { extractEffects, type ExtractResult } from '../src/extract.ts';

function extract(source: string, fileName = 'Comp.tsx'): Extract<ExtractResult, { ok: true }> {
  const result = extractEffects(source, fileName, `./${fileName}`, { shouldStripComments: false });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result;
}

describe('which calls count', () => {
  it('finds all three hooks, bare and as a member call', () => {
    const { effects } = extract(`
function A() {
  useEffect(() => {});
  React.useEffect(() => {});
  useLayoutEffect(() => {});
  React.useInsertionEffect(() => {});
}
`);
    expect(effects.map((effect) => effect.hook)).toEqual([
      'useEffect',
      'useEffect',
      'useLayoutEffect',
      'useInsertionEffect',
    ]);
  });

  it('ignores other hooks and computed member calls', () => {
    const { effects, unresolved } = extract(`
useCallback(() => {});
obj['useEffect'](() => {});
`);
    expect(effects).toEqual([]);
    expect(unresolved).toEqual([]);
  });

  it('ignores a call with no arguments', () => {
    const { effects, unresolved } = extract('useEffect();\n');
    expect(effects).toEqual([]);
    expect(unresolved).toEqual([]);
  });
});

describe('deps', () => {
  it.each([
    ['useEffect(() => {});', null],
    ['useEffect(() => {}, []);', []],
    ['useEffect(() => {}, [a, b.c, `x${y}`]);', ['a', 'b.c', '`x${y}`']],
    ['useEffect(() => {}, deps);', null],
  ])('reads %s', (source, deps) => {
    expect(extract(source).effects[0]?.deps).toEqual(deps);
  });
});

describe('component', () => {
  it.each([
    ['function App() { useEffect(() => {}); }', 'App'],
    ['export default function App() { useEffect(() => {}); }', 'App'],
    ['const useThing = () => { useEffect(() => {}); };', 'useThing'],
    ['const Thing = function () { useEffect(() => {}); };', 'Thing'],
    ['useEffect(() => {});', null],
  ])('names the component of %s', (source, component) => {
    expect(extract(source).effects[0]?.component).toBe(component);
  });
});

describe('lines, raw, and body', () => {
  const source = [
    'import { useEffect } from "react";',
    'export function Comp() {',
    '  useEffect(() => {',
    '    run();',
    '  }, []);',
    '}',
    '',
  ].join('\n');

  it('reports the lines the call spans', () => {
    const [effect] = extract(source).effects;
    expect(effect?.startLine).toBe(3);
    expect(effect?.endLine).toBe(5);
  });

  it('keeps the whole call as raw and the block contents as body', () => {
    const [effect] = extract(source).effects;
    expect(effect?.raw).toBe('useEffect(() => {\n    run();\n  }, [])');
    expect(effect?.body).toBe('run();');
  });

  it('uses the expression as the body of a concise arrow', () => {
    expect(extract('useEffect(() => subscribe(x), [x]);').effects[0]?.body).toBe('subscribe(x)');
  });

  it('gives an empty body for an empty block', () => {
    expect(extract('useEffect(() => {}, []);').effects[0]?.body).toBe('');
  });

  it('returns effects in source order', () => {
    const { effects } = extract('useEffect(() => { a(); });\nuseEffect(() => { b(); });\n');
    expect(effects.map((effect) => effect.body)).toEqual(['a();', 'b();']);
  });

  it('records the display path as the file', () => {
    expect(extract(source).effects[0]?.file).toBe('./Comp.tsx');
  });

  it('measures lines and slices correctly after non-ASCII text', () => {
    const arabic = `const s = "عربي 🙂";\n${source}`;
    const [effect] = extract(arabic).effects;
    expect(effect?.startLine).toBe(4);
    expect(effect?.raw).toBe('useEffect(() => {\n    run();\n  }, [])');
  });

  it('counts lines the same with CRLF line endings', () => {
    const [effect] = extract(source.replaceAll('\n', '\r\n')).effects;
    expect(effect?.startLine).toBe(3);
    expect(effect?.endLine).toBe(5);
  });

  it('parses JSX inside a .js file', () => {
    const jsx = 'function A() { useEffect(() => {}, []); return <div />; }\n';
    expect(extract(jsx, 'legacy.js').effects).toHaveLength(1);
  });
});

describe('unresolved effects', () => {
  it('lists a callback that is not written inline', () => {
    const { effects, unresolved } = extract(
      'function A() {\n  useEffect(handler, [id]);\n  useLayoutEffect(makeEffect(x));\n}\n'
    );
    expect(effects).toEqual([]);
    expect(unresolved).toEqual([
      {
        file: './Comp.tsx',
        component: 'A',
        hook: 'useEffect',
        startLine: 2,
        endLine: 2,
        raw: 'useEffect(handler, [id])',
        deps: ['id'],
      },
      {
        file: './Comp.tsx',
        component: 'A',
        hook: 'useLayoutEffect',
        startLine: 3,
        endLine: 3,
        raw: 'useLayoutEffect(makeEffect(x))',
        deps: null,
      },
    ]);
  });
});

describe('parse failures', () => {
  it('returns the first error as the reason', () => {
    const result = extractEffects('function (', 'Bad.tsx', './Bad.tsx', {
      shouldStripComments: false,
    });
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.reason).not.toBe('');
  });
});

describe('shouldStripComments option', () => {
  const source = 'useEffect(() => {\n  // set up\n  run(); /* now */\n}, []);\n';

  it('strips comments from raw and body when set', () => {
    const result = extractEffects(source, 'Comp.tsx', './Comp.tsx', { shouldStripComments: true });
    const [effect] = result.ok ? result.effects : [];
    expect(effect?.raw).toBe('useEffect(() => {\n  run();\n}, [])');
    expect(effect?.body).toBe('run();');
  });

  it('keeps comments when not set', () => {
    const [effect] = extract(source).effects;
    expect(effect?.raw).toContain('// set up');
    expect(effect?.raw).toContain('/* now */');
  });

  it('strips a comment between statements from the body', () => {
    const between = 'useEffect(() => {\n  a(); // first\n  b();\n}, []);\n';
    const result = extractEffects(between, 'Comp.tsx', './Comp.tsx', { shouldStripComments: true });
    expect(result.ok ? result.effects[0]?.body : '').toBe('a();\n  b();');
  });
});
