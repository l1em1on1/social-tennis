export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${n}${suffix[n % 10] ?? "th"}`;
}

/** "3rd of 5", or "=2nd of 5" where the tie-breaks don't separate them. */
export const describeStanding = ({ rank, tied, of }: { rank: number; tied: boolean; of: number }): string =>
  `${tied ? "=" : ""}${ordinal(rank)} of ${of}`;
