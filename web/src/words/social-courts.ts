import { andList } from "@/lib/list";
import { courtName } from "@/words/courts";

export const courtCount = (courts: number): string => `${courts} ${courts === 1 ? "court" : "courts"}`;

export const socialCourtWords = {
  none: "No courts",
  several: (numbers: readonly number[]) => `Courts ${andList(numbers.map(String))}`,
  /** The week has fewer courts than when it was drawn: its managers draw again. */
  gone: "No court now",
  clash: ({ socials, court }: { socials: readonly string[]; court: number }) =>
    `Heads-up: ${andList(socials)} ${socials.length === 1 ? "has" : "have"} ${courtName(court)} then too.`,
};

export function describeCourtsFilled({ doublesCourts, singlesCourts }: { doublesCourts: number; singlesCourts: number }): string {
  const doubles = doublesCourts === 0 ? null : `${doublesCourts} doubles ${doublesCourts === 1 ? "court" : "courts"}`;
  const singles = singlesCourts === 0 ? null : singlesCourts === 1 ? "a singles court" : `${singlesCourts} singles courts`;
  return [doubles, singles].filter(Boolean).join(" and ") || "no courts yet";
}
