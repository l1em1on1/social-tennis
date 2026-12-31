import type { RiverStart, SocialFormat, SocialGender, SocialRatingWeight, SocialSingles } from "@/lib/social";

interface Option {
  label: string;
  rule: string;
}

export const formatWords: Record<SocialFormat, Option> = {
  FullRedraw: { label: "Full redraw", rule: "Every round is mixed afresh, with even sides." },
  NeighbouringCourts: {
    label: "Neighbouring courts",
    rule: "Similar levels share a court, and each round everyone moves to the next court along.",
  },
  UpAndDownTheRiver: {
    label: "Up and down the river",
    rule: "We draw round 1. Then winners go up a court, losers go down, and pairs split.",
  },
};

export const riverStartWords: Record<RiverStart, Option> = {
  ByLevel: { label: "By level", rule: "The strongest start on court 1." },
  AtRandom: { label: "At random", rule: "Anyone can start on any court." },
};

export const singlesWords: Record<SocialSingles, Option & { described: string }> = {
  None: { label: "No singles", described: "No singles", rule: "Doubles only. Anyone left over waits." },
  Allowed: {
    label: "Allowed",
    described: "Singles allowed",
    rule: "Two left over get a singles court if two or more tick “Happy to play singles”. Everyone who ticked takes turns on it.",
  },
  Only: { label: "Singles only", described: "Singles only", rule: "Two to a court." },
};

export const ratingWeightWords: Record<SocialRatingWeight, Option> = {
  Full: { label: "In full", rule: "As much as a league game." },
  Half: { label: "Half", rule: "Half as much as a league game, since social games are shorter." },
  None: { label: "Not at all", rule: "Its scores don't change anyone's rating." },
};

const anyone = "Anyone";
export const whoForWords = {
  anyone,
  genders: { "": anyone, Female: "Women", Male: "Men" } satisfies Record<"" | SocialGender, string>,
  /** One that's invitation only, as its managers and its members see it. */
  invited: { manager: "Invited members", member: "Private" },
};
