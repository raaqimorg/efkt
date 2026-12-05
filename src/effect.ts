export const HOOKS = ['useEffect', 'useLayoutEffect', 'useInsertionEffect'] as const;

export type Hook = (typeof HOOKS)[number];

export type Effect = {
  file: string;
  component: string | null;
  hook: Hook;
  startLine: number;
  endLine: number;
  body: string;
  raw: string;
  deps: string[] | null;
  hasCleanup: boolean;
};

export type UnresolvedEffect = Omit<Effect, 'body' | 'hasCleanup'>;

export type SkippedFile = { file: string; reason: string };
