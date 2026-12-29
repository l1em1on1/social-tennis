import { notices } from "@/lib/writes/core";

export const deletionWords = {
  league: { open: "Delete league", confirm: "Permanently delete league", losses: "all stages, games and results" },
  social: {
    open: "Delete social",
    confirm: "Permanently delete social",
    losses: "all past and future weeks, draws and results, including uploaded results",
  },
  title: (name: string): string => `Delete ${name}?`,
  pending: "Deleting…",
  warning: ({ name, clubName, losses }: { name: string; clubName: string; losses: string }): string =>
    `This deletes ${name} at ${clubName}, including ${losses}. You can't undo this. Members stay in the club. Their ratings will update at the next calculation.`,
  ratings: "Ratings update tonight.",
  recalculate: "Go to Admin to recalculate ratings now",
};

export const competitionNotices = notices("competition", {
  refused: {
    gone: {
      title: "Nothing deleted",
      description: "We couldn't find that league or social in this club. Check the list in case someone already deleted it.",
    },
  },
  done: {
    league: "Done! The league and its results have been deleted.",
    social: "Done! The social and its results have been deleted.",
  },
});
