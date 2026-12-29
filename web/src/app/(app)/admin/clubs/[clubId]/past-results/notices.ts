import { notices } from "@/lib/writes/core";

/** What became of a Club's Past results, above its cards: a file the API couldn't read, a save refused, or a save or a removal. */
export const pastResultsNotices = notices("past-results", {
  refused: {
    gone: { title: "Those results are no longer available", description: "Check the club and Social before uploading again." },
    "past-results-overlap": {
      title: "Some games look familiar",
      description:
        "Nothing was saved. Check for the same date, players and score in another file or a Social, then upload a file without those games.",
    },
    file: {
      title: "That file didn't upload",
      // The API's limits: PastResultsWorkbook.MaxBytes, and MaxRows, which counts the rows it refuses too.
      description:
        "Upload the club's spreadsheet as an Excel workbook (.xlsx) up to 1 MB, with a “Doubles results” or a “Singles results” sheet and up to 5,000 rows.",
    },
    "shared-name-not-picked": {
      title: "Those results weren't saved",
      description: "Pick whose results each shared name is. If a new one's shown up, someone with that name has joined the club since.",
    },
    invalid: { title: "Those results weren't saved", description: "Pick each level from the list, then save again." },
  },
  done: {
    saved: "All set! Results saved. They'll count tonight, or sooner if you tap Recalculate ratings on Admin.",
    discarded: "Got it! Nothing from that file was saved.",
    removed: "Got it! Results removed. Ratings update tonight, or sooner if you tap Recalculate ratings on Admin.",
  },
});
