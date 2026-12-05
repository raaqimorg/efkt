import { describe, expect, it } from 'vitest';
import { parseCliArgs } from '../src/args.ts';
import { EfktError } from '../src/errors.ts';

describe('parseCliArgs', () => {
  it('defaults to Markdown on the current folder', () => {
    expect(parseCliArgs([])).toEqual({
      kind: 'run',
      options: {
        path: './',
        format: 'md',
        limit: null,
        category: null,
        shouldStripComments: false,
      },
    });
  });

  it('reads every option', () => {
    expect(
      parseCliArgs([
        'src',
        '--json',
        '--limit',
        '5',
        '--case',
        'reactive.plain',
        '--strip-comments',
      ])
    ).toEqual({
      kind: 'run',
      options: {
        path: 'src',
        format: 'json',
        limit: 5,
        category: { group: 'reactive', subgroup: 'plain' },
        shouldStripComments: true,
      },
    });
  });

  it('accepts --md', () => {
    expect(parseCliArgs(['--md'])).toMatchObject({ kind: 'run', options: { format: 'md' } });
  });

  it('rejects --json with --md', () => {
    expect(() => parseCliArgs(['--json', '--md'])).toThrow(
      new EfktError('cannot use both --json and --md')
    );
  });

  it.each([
    [['--limit', '0'], 'invalid --limit value: 0'],
    [['--limit', '2.5'], 'invalid --limit value: 2.5'],
    [['--limit', 'x'], 'invalid --limit value: x'],
    [['--case', 'once'], 'invalid --case value: once'],
    [['--case', 'foo.plain'], 'invalid --case value: foo.plain'],
  ])('rejects %j', (argv, message) => {
    expect(() => parseCliArgs(argv)).toThrow(new EfktError(message));
  });

  it.each([[['--nope']], [['a', 'b']], [['--limit']]])('rejects %j', (argv) => {
    expect(() => parseCliArgs(argv)).toThrow(EfktError);
  });

  it('answers --help before anything else', () => {
    expect(parseCliArgs(['--json', '--help'])).toEqual({ kind: 'help' });
  });

  it('answers --version', () => {
    expect(parseCliArgs(['--version'])).toEqual({ kind: 'version' });
  });
});
