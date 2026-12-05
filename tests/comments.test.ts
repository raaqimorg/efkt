import { parseSync } from 'oxc-parser';
import { describe, expect, it } from 'vitest';
import { stripComments } from '../src/comments.ts';

function strip(source: string): string {
  const { comments } = parseSync('Comp.tsx', source);
  return stripComments(source, 0, source.length, comments);
}

describe('stripComments', () => {
  it('keeps a URL inside a string and drops the line comment after it', () => {
    expect(strip('fetch("https://api.example.com"); // go')).toBe(
      'fetch("https://api.example.com");'
    );
  });

  it('leaves comment-like text in strings, templates, and regexes alone', () => {
    const code = "const a = '/* not a comment */';\nconst b = `// nor this`;\nconst c = /\\/\\/x/;";
    expect(strip(code)).toBe(code);
  });

  it('leaves at most one empty line where a block comment was', () => {
    expect(strip('a();\n\n/*\n * long\n */\n\nb();')).toBe('a();\n\nb();');
  });

  it('handles CRLF line endings', () => {
    const result = strip('a(); // one\r\n// two\r\n\r\n\r\nb();');
    expect(result.replaceAll('\r', '')).toBe('a();\n\nb();');
    expect(result.split('\n').some((line) => line === '\r')).toBe(false);
  });

  it('removes only comments inside the range', () => {
    const source = '/* before */ a(); /* inside */ b(); // after';
    const start = source.indexOf('a()');
    const end = source.indexOf(' // after');
    const { comments } = parseSync('Comp.tsx', source);
    expect(stripComments(source, start, end, comments)).toBe('a();  b();');
  });
});
