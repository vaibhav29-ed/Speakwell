/**
 * Marks point at character ranges in a transcript people can edit. Each keystroke is
 * one splice, and these helpers move the ranges with it so underlines never drift.
 */
export interface Range {
  start: number;
  end: number;
}

interface Splice {
  at: number;
  removed: number;
  added: number;
}

export function spliceBetween(before: string, after: string): Splice {
  const limit = Math.min(before.length, after.length);
  let head = 0;
  while (head < limit && before[head] === after[head]) head++;
  let tail = 0;
  while (
    tail < limit - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail++;
  // A deleted word may share its first letters with the next word.
  // Prefer the complete word boundary when both splices are equivalent.
  if (before.length > after.length && head + tail === after.length) {
    let boundary = head;
    while (
      boundary > 0 &&
      !/\s/.test(after[boundary - 1]) &&
      before[boundary - 1] ===
        before[boundary - 1 + before.length - after.length]
    )
      boundary--;
    if (boundary === 0 || /\s/.test(after[boundary - 1])) {
      tail += head - boundary;
      head = boundary;
    }
  }
  return {
    at: head,
    removed: before.length - head - tail,
    added: after.length - head - tail,
  };
}

/** Returns null when the marked words were deleted. */
export function shiftRange(
  range: Range,
  { at, removed, added }: Splice,
): Range | null {
  const cut = at + removed;
  if (range.end <= at) return range;
  if (range.start >= cut)
    return {
      start: range.start + added - removed,
      end: range.end + added - removed,
    };
  const start = range.start < at ? range.start : at + added;
  const end = range.end >= cut ? range.end + added - removed : at;
  return end > start ? { start, end } : null;
}
