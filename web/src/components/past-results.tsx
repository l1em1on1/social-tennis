import type { components } from "@/lib/api/schema";
import { Card } from "@/components/ui/card";
import { Field, controlClasses } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removePastResults, savePastResults, uploadPastResults } from "@/lib/actions/past-results";
import { LEVELS } from "@/lib/club";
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
      <Field
        id="past-results-file"
        label="The club's spreadsheet"
        hint="An Excel workbook (.xlsx) with a “Doubles results” sheet, a “Singles results” sheet, or both, as the club keeps them, under 1 MB. We'll show you what we read before anything's saved."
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

/** What an upload holds: its results, whose names match a player of the club, and rows not read. */
function WhatWasRead({ summary, newNames }: { summary: Summary; newNames: string }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        {summary.counted === 0
          ? "No results we could read."
          : `${count(summary.counted, "result", "results")}, from ${longDate(summary.from!)} to ${longDate(summary.to!)}.`}
      </p>
      {summary.names > 0 && (
        <p className="text-fg-muted">
          {count(summary.matched, "name matches", "names match")} a player of the club.
          {summary.newNames.length > 0 && ` ${count(summary.newNames.length, "name is", "names are")} ${newNames}.`}
        </p>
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

/** One of the players with a shared name, told apart: their email, or that they're not claimed yet, and their level. */
const describePlayer = ({ email, level }: Schemas["PastResultNamePlayer"]) =>
  [email ?? "not given to anyone yet", level === null ? "no level" : `level ${level}`].join(" · ");

/** Whose each shared name is, one of the players who have it: a plain radio group each, which the save sends. */
function SharedNamePicks({ shared }: { shared: Schemas["SharedPastResultName"][] }) {
  return (
    <div className="flex flex-col gap-4">
      {shared.map((name, i) => (
        <fieldset key={name.name} className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">Which {name.name}?</legend>
          <input type="hidden" name={`pickName-${i}`} value={name.name} />
          {name.players.map((player) => (
            <label key={player.playerId} className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="radio"
                name={`pick-${i}`}
                value={player.playerId}
                required
                className="size-5 shrink-0 accent-[var(--color-accent)]"
              />
              <span>
                <span className="font-medium">{player.name}</span>
                <span className="text-fg-muted"> · {describePlayer(player)}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

/** A level for each new name, if the Admin knows it: blank leaves them without one. */
function NewNameLevels({ names }: { names: string[] }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">New players</legend>
      <p className="text-sm text-fg-muted">
        Give each a level if you know it, and their rating starts there. Left blank, they start where level 1 does. Only the club&apos;s
        managers see them, and they can give each to the person by email.
      </p>
      <ul className="flex flex-col divide-y divide-border">
        {names.map((name, i) => (
          <li key={name} className="flex items-center gap-3 py-1">
            <input type="hidden" name="newName" value={name} />
            <label htmlFor={`new-level-${i}`} className="min-w-0 flex-1 truncate text-sm font-medium">
              {name}
            </label>
            <Select id={`new-level-${i}`} name="level" defaultValue="" className="w-28">
              <option value="">No level</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  Level {level}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/**
 * The preview the Admin looks over: whose each shared name is, a level for each new name, then save it, replacing
 * what's saved, or discard it.
 */
export function PastResultsPreview({ clubId, preview, replaces }: { clubId: string; preview: Summary; replaces: boolean }) {
  return (
    <Card title="Check before saving">
      <WhatWasRead summary={preview} newNames="new: saving adds each as a player of the club" />
      <form action={savePastResults} className="mt-4 flex flex-col gap-4">
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="uploadId" value={preview.id} />
        {preview.sharedNames.length > 0 && (
          <>
            <p className="text-sm text-fg-muted">More than one player has each of these names. Pick whose results they are.</p>
            <SharedNamePicks shared={preview.sharedNames} />
          </>
        )}
        {preview.newNames.length > 0 && <NewNameLevels names={preview.newNames} />}
        <p className="text-sm text-fg-muted">
          {replaces
            ? "Saving replaces the results saved before, and the new players they added that these don't name. Tonight's ratings count these instead."
            : "Once saved, tonight's ratings count these, in date order with the club's own games."}
        </p>
        <SubmitButton pendingLabel="Saving…" className="md:self-start">
          Save these results
        </SubmitButton>
      </form>
      <form action={removePastResults} className="mt-3">
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="uploadId" value={preview.id} />
        <SubmitButton variant="secondary" pendingLabel="Discarding…">
          Discard
        </SubmitButton>
      </form>
    </Card>
  );
}

/** The results the ratings count, and how to remove them. */
export function PastResultsSaved({ clubId, saved }: { clubId: string; saved: Summary | null }) {
  return (
    <Card title="Saved results">
      {saved ? (
        <>
          <WhatWasRead summary={saved} newNames="no longer a player's here, so they count as someone new" />
          {saved.sharedNames.length > 0 && (
            <div className="mt-3 text-sm">
              <p className="text-fg-muted">
                More than one member has each of these names now, so we can&apos;t tell whose results they are. They count for no one:
              </p>
              <ul className="list-disc pl-5">
                {saved.sharedNames.map(({ name }) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4">
            <Sheet title="Remove the past results?" trigger="Remove past results">
              <p className="text-fg-muted">
                Tonight&apos;s ratings won&apos;t count them, and the players they added go too, unless a manager has given them to someone.
                You can upload the file again any time.
              </p>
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
