import { socialDrawWords } from "@/words/social-draw";

export const socialWeekWords = {
  times: "Times",
  courts: "Courts",
  draw: "Draw",
  singles: "Singles",
  scores: "Scores",
  note: "Note",
  title: "This week",
  page: "A week of a social",
  run: "Run this week",
  kept: "Kept",
  notKept: "Not kept",
  changed: "This week has changed some of the social's settings for itself.",
  list: (count: number) => `The list (${count})`,
  schedule: ({ start, end, rounds, minutes }: { start: string; end: string; rounds: number; minutes: number }) =>
    `${start}–${end}, ${socialDrawWords.rounds(rounds)} of ${minutes} minutes`,
};
