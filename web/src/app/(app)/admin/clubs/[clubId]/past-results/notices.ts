import { notices } from "@/lib/writes/core";

/** What became of a Club's Past results, above its cards: a file the API couldn't read, or a save or a removal. */
export const pastResultsNotices = notices("past-results", {
  refused: {
    file: {
      title: "That file didn't upload",
      // The API's limits: PastResultsWorkbook.MaxBytes, and MaxRows, which counts the rows it refuses too.
      description:
        "Upload the club's spreadsheet as an Excel workbook (.xlsx) up to 1 MB, with a “Doubles results” or a “Singles results” sheet and up to 5,000 rows.",
    },
  },
  done: {
    saved: "All set! These results count from tonight's ratings.",
    discarded: "Got it! Nothing from that file was saved.",
    removed: "Got it! Tonight's ratings won't count those results.",
  },
});
