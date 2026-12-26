import { notices } from "@/lib/writes/core";

export const weekNotices = notices("week", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "One of your times is missing or ends before it starts. Fix it and try again.",
    },
  },
  done: { saved: "All set! Days you've picked will use these times, except any you changed." },
});
