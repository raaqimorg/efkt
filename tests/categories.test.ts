import { describe, expect, it } from 'vitest';
import { CATEGORY_INFO, GROUPS, SUBGROUPS, classify, parseCategory } from '../src/categories.ts';

describe('classify', () => {
  it('puts an effect with no dependency array in untracked', () => {
    expect(classify(null, false)).toEqual({ group: 'untracked', subgroup: 'plain' });
    expect(classify(null, true)).toEqual({ group: 'untracked', subgroup: 'cleanup' });
  });

  it('puts an effect with an empty array in once', () => {
    expect(classify([], false)).toEqual({ group: 'once', subgroup: 'plain' });
  });

  it('puts an effect with dependencies in reactive', () => {
    expect(classify(['a'], true)).toEqual({ group: 'reactive', subgroup: 'cleanup' });
  });
});

describe('parseCategory', () => {
  it('reads group.subgroup', () => {
    expect(parseCategory('once.cleanup')).toEqual({ group: 'once', subgroup: 'cleanup' });
  });

  it.each(['once', 'once.cleanup.x', 'foo.plain', 'once.foo', ''])('rejects %j', (text) => {
    expect(parseCategory(text)).toBeNull();
  });
});

describe('CATEGORY_INFO', () => {
  it('holds one risk label per category', () => {
    expect(CATEGORY_INFO.untracked.plain.risk).toBe('🔴 High');
    expect(CATEGORY_INFO.untracked.cleanup.risk).toBe('🟠 Medium');
    expect(CATEGORY_INFO.reactive.plain.risk).toBe('🟡 Medium');
    expect(CATEGORY_INFO.reactive.cleanup.risk).toBe('🟢 Low');
    expect(CATEGORY_INFO.once.plain.risk).toBe('🟡 Low');
    expect(CATEGORY_INFO.once.cleanup.risk).toBe('🟢 Low');
  });

  it('describes every category', () => {
    for (const group of GROUPS) {
      for (const subgroup of SUBGROUPS) {
        expect(CATEGORY_INFO[group][subgroup].description.length).toBeGreaterThan(20);
      }
    }
  });
});
