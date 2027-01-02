import type { ScoreSet } from "@/lib/score";

/** Null for anything else: with no digits, or too many. */
const wholeNumber = (value: FormDataEntryValue | null | undefined, digits = 3): number | null =>
  typeof value === "string" && new RegExp(`^\\d{1,${digits}}$`).test(value) ? Number(value) : null;

export const versionFrom = (formData: FormData): number | null => wholeNumber(formData.get("version"), 10);

/** What `SetFields` and the retirement's choice send. Null for values the form never offers. */
export function scoreFrom(formData: FormData): { sets: ScoreSet[]; retirementWinner: number | null } | null {
  const [firsts, seconds] = ["first", "second"].map((name) => formData.getAll(name).map((value) => wholeNumber(value)));
  const [firstTiebreaks, secondTiebreaks] = ["firstTiebreak", "secondTiebreak"].map((name) => formData.getAll(name));
  const winner = formData.get("retirementWinner");
  if (
    [seconds, firstTiebreaks, secondTiebreaks].some((values) => values.length !== firsts.length) ||
    [...firsts, ...seconds].includes(null) ||
    (winner !== null && winner !== "1" && winner !== "2")
  ) {
    return null;
  }
  return {
    sets: firsts.map((first, index) => ({
      first: first!,
      second: seconds[index]!,
      firstTiebreak: wholeNumber(firstTiebreaks[index]),
      secondTiebreak: wholeNumber(secondTiebreaks[index]),
    })),
    retirementWinner: winner === null ? null : Number(winner),
  };
}
