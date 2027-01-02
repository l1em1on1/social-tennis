const wordsOf = (name: string): string[] => name.toLowerCase().match(/\p{L}+/gu) ?? [];

/** "Jon" and "Jonathan", "Micheal" and "Michael", "Smyth" and "Smith". */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 3) return false;
  return long.startsWith(short) || (short.length > 3 && oneSlipApart(short, long));
}

/** One letter changed, added or left out, or two swapped. */
function oneSlipApart(a: string, b: string): boolean {
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  const [left, right] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  return (left.length <= 1 && right.length <= 1) || (left.length === 2 && right === left[1] + left[0]);
}

/** Those who share a word of the name, the most words first, apart from everyone else, who keep their order. */
export function bySimilarity<Named extends { name: string }>(
  name: string,
  players: readonly Named[],
): { similar: Named[]; others: Named[] } {
  const asked = wordsOf(name);
  const scored = players.map((player) => {
    const words = wordsOf(player.name);
    return { player, shared: asked.filter((word) => words.some((other) => alike(word, other))).length };
  });
  return {
    similar: scored
      .filter(({ shared }) => shared > 0)
      .sort((a, b) => b.shared - a.shared)
      .map(({ player }) => player),
    others: scored.filter(({ shared }) => shared === 0).map(({ player }) => player),
  };
}
