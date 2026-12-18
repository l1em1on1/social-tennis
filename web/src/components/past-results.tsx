import type { components } from "@/lib/api/schema";
import { Card } from "@/components/ui/card";
import { Field, controlClasses } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removePastResults, savePastResults, uploadPastResults } from "@/lib/actions/past-results";
import { sayDate } from "@/lib/dates";

type Schemas = components["schemas"];
type Summary = Schemas["PastResultsSummary"];

/** Why a row wasn't read, as it ends "Doubles results, row 14: …". */
const REASONS: Record<Schemas["PastResultRefusalReason"], string> = {
  PlayerMissing: "a player's missing",
  ScoreMissing: "the score's missing",
  DateMissing: "the date's missing",
  WrongKind: "a cell isn't a name, a number of games or a date",
  SamePersonTwice: "the same name's in twice",
  DateInFuture: "that date hasn't come yet",
  DateTooOld: "it's more than two years old",
};

/** Each sheet as the spreadsheet names it. */
const SHEETS: Record<Schemas["PastResultSheet"], string> = { Doubles: "Doubles results", Singles: "Singles results" };

const longDate = (day: string) => sayDate(day, { day: "numeric", month: "long", year: "numeric" });

/** How many of something, in words that agree with it: "1 result", "3 results". */
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/**
 * The upload form: the Club's spreadsheet, as it is. It works without script, as a plain form whose action redirects
 * back here with the preview to look over (ADR-0042). Sent with no file, it lands on the same notice as a file the API
 * can't read (`uploadPastResults`).
 */
export function PastResultsUploadForm({ clubId }: { clubId: string }) {
  return (
    <form action={uploadPastResults} className="flex flex-col gap-3">
      <input type="hidden" name="clubId" value={clubId} />
      {/* Up to 1 MB: the API's limit, PastResultsWorkbook.MaxBytes. */}
      <Field
        id="past-results-file"
        label="The club's spreadsheet"
        hint="An Excel workbook (.xlsx) with a “Doubles results” sheet, a “Singles results” sheet, or both, as the club keeps them, up to 1 MB. We'll show you what we read before anything's saved."
      >
        {(control) => (
          <input
            {...control}
            type="file"
            name="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className={`${controlClasses} py-2`}
          />
        )}
      </Field>
      <SubmitButton pendingLabel="Reading…" className="md:self-start">
        Check the file
      </SubmitButton>
    </form>
  );
}

/** What an upload holds: its results, whose names match a member, names shared by two, and rows not read. */
function WhatWasRead({ summary }: { summary: Summary }) {
  const unmatched = summary.names - summary.matched - summary.sharedNames.length;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        {summary.counted === 0
          ? "No results we could read."
          : `${count(summary.counted, "result", "results")}, from ${longDate(summary.from!)} to ${longDate(summary.to!)}.`}
      </p>
      {summary.names > 0 && (
        <p className="text-fg-muted">
          {count(summary.matched, "name matches", "names match")} a member of the club.
          {unmatched > 0 && ` The other ${count(unmatched, "player counts", "players count")} as someone new, starting at level 1.`}
        </p>
      )}
      {summary.sharedNames.length > 0 && (
        <div>
          <p className="text-fg-muted">
            More than one member has each of these names, so we can&apos;t tell whose results they are. They count for no one:
          </p>
          <ul className="list-disc pl-5">
            {summary.sharedNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      )}
      {summary.refused.length > 0 && (
        <details>
          <summary className="cursor-pointer">{count(summary.refused.length, "row", "rows")} we couldn&apos;t read</summary>
          <ul className="mt-2 list-disc pl-5">
            {summary.refused.map((row) => (
              <li key={`${row.sheet}-${row.row}`}>
                {SHEETS[row.sheet]}, row {row.row}: {REASONS[row.reason]}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** The preview the Admin looks over: save it, replacing what's saved, or discard it. */
export function PastResultsPreview({ clubId, preview, replaces }: { clubId: string; preview: Summary; replaces: boolean }) {
  return (
    <Card title="Check before saving">
      <WhatWasRead summary={preview} />
      <p className="mt-3 text-sm text-fg-muted">
        {replaces
          ? "Saving replaces the results saved before. Tonight's ratings count these instead."
          : "Once saved, tonight's ratings count these, in date order with the club's own games."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <form action={savePastResults}>
          <input type="hidden" name="clubId" value={clubId} />
          <input type="hidden" name="uploadId" value={preview.id} />
          <SubmitButton pendingLabel="Saving…">Save these results</SubmitButton>
        </form>
        <form action={removePastResults}>
          <input type="hidden" name="clubId" value={clubId} />
          <input type="hidden" name="uploadId" value={preview.id} />
          <SubmitButton variant="secondary" pendingLabel="Discarding…">
            Discard
          </SubmitButton>
        </form>
      </div>
    </Card>
  );
}

/** The results the ratings count, and how to remove them. */
export function PastResultsSaved({ clubId, saved }: { clubId: string; saved: Summary | null }) {
  return (
    <Card title="Saved results">
      {saved ? (
        <>
          <WhatWasRead summary={saved} />
          <div className="mt-4">
            <Sheet title="Remove the past results?" trigger="Remove past results">
              <p className="text-fg-muted">Tonight&apos;s ratings won&apos;t count them. You can upload the file again any time.</p>
              <form action={removePastResults}>
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="uploadId" value={saved.id} />
                <input type="hidden" name="saved" value="true" />
                <SubmitButton variant="danger" fullWidth pendingLabel="Removing…">
                  Remove past results
                </SubmitButton>
              </form>
            </Sheet>
          </div>
        </>
      ) : (
        <p className="text-sm text-fg-muted">None yet. Upload the club&apos;s spreadsheet to count results from before it used the app.</p>
      )}
    </Card>
  );
}
