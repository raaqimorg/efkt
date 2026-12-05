export const GROUPS = ['untracked', 'reactive', 'once'] as const;
export const SUBGROUPS = ['plain', 'cleanup'] as const;

export type Group = (typeof GROUPS)[number];
export type Subgroup = (typeof SUBGROUPS)[number];
export type Category = { group: Group; subgroup: Subgroup };

type CategoryInfo = { description: string; risk: string };

export const CATEGORY_INFO: Record<Group, Record<Subgroup, CategoryInfo>> = {
  untracked: {
    plain: {
      description:
        'No dependency array, no cleanup. Reruns on every render. Highest risk of stale closures and infinite loops.',
      risk: '🔴 High',
    },
    cleanup: {
      description:
        'No dependency array, but returns a cleanup function. Still reruns every render; cleanup reduces leak risk.',
      risk: '🟠 Medium',
    },
  },
  reactive: {
    plain: {
      description:
        'Runs when listed dependencies change. No cleanup, so subscriptions or timers may leak.',
      risk: '🟡 Medium',
    },
    cleanup: {
      description:
        'Runs when dependencies change and cleans up before each re-run. Recommended pattern.',
      risk: '🟢 Low',
    },
  },
  once: {
    plain: {
      description:
        'Empty dependency array, runs once on mount. No cleanup; fine for fire-and-forget fetches.',
      risk: '🟡 Low',
    },
    cleanup: {
      description:
        'Empty dependency array, runs once on mount and cleans up on unmount. Usually safe.',
      risk: '🟢 Low',
    },
  },
};

export function classify(deps: readonly string[] | null, hasCleanup: boolean): Category {
  const subgroup: Subgroup = hasCleanup ? 'cleanup' : 'plain';
  if (deps === null) {
    return { group: 'untracked', subgroup };
  }
  return { group: deps.length === 0 ? 'once' : 'reactive', subgroup };
}

function isGroup(text: string): text is Group {
  return GROUPS.some((group) => group === text);
}

function isSubgroup(text: string): text is Subgroup {
  return SUBGROUPS.some((subgroup) => subgroup === text);
}

/** Reads `group.subgroup`, as `--case` takes it. Returns null for anything else. */
export function parseCategory(text: string): Category | null {
  const parts = text.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [group = '', subgroup = ''] = parts;
  if (!isGroup(group) || !isSubgroup(subgroup)) {
    return null;
  }
  return { group, subgroup };
}
