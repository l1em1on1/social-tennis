/** The API reads an offset as an int32, and refuses a larger one (400). */
const MAX_OFFSET = 2_147_483_647;

/** Where a page of a list starts, from its URL: a whole number, or the list's start. */
export const pageStart = (offset: string | string[] | undefined): number =>
  Math.min(MAX_OFFSET, Math.max(0, Number.parseInt(typeof offset === "string" ? offset : "", 10) || 0));

/**
 * Where the pages before and after one start, for those there are. From past the list's end (an offset typed by hand),
 * the one before is the last.
 */
export function pagesBeside({ start, total, size }: { start: number; total: number; size: number }): {
  previous?: number;
  next?: number;
} {
  const lastStart = Math.max(0, Math.floor((total - 1) / size) * size);
  return {
    previous: start > 0 ? Math.max(0, Math.min(start - size, lastStart)) : undefined,
    next: start + size < total ? start + size : undefined,
  };
}
