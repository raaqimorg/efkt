type Range = { start: number; end: number };

/** A comment isOnOwnLine on its line takes the whole line with it, so no empty line is left behind. */
function cutFor(source: string, comment: Range, start: number, end: number): Range {
  const lineStart = source.lastIndexOf('\n', comment.start - 1) + 1;
  const newline = source.indexOf('\n', comment.end);
  const lineEnd = newline === -1 ? source.length : newline + 1;
  const isOnOwnLine =
    source.slice(lineStart, comment.start).trim() === '' &&
    source.slice(comment.end, lineEnd).trim() === '';
  if (!isOnOwnLine) {
    return comment;
  }
  return { start: Math.max(lineStart, start), end: Math.min(lineEnd, end) };
}

/**
 * The text of `source` from `start` to `end`, minus every comment that lies wholly
 * inside that range. Comment ranges come from the parser, so strings, templates,
 * and regexes are never touched.
 */
export function stripComments(
  source: string,
  start: number,
  end: number,
  comments: readonly Range[]
): string {
  let text = '';
  let cursor = start;
  for (const comment of comments) {
    if (comment.start < start || comment.end > end) {
      continue;
    }
    const cut = cutFor(source, comment, start, end);
    if (cut.start >= cursor) {
      text += source.slice(cursor, cut.start);
    }
    cursor = Math.max(cursor, cut.end);
  }
  text += source.slice(cursor, end);
  return text
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replaceAll(/\n{3,}/gu, '\n\n')
    .trim();
}
