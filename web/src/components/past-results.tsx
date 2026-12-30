import { uploadWords } from "@/words/past-upload";
import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { Card } from "@/components/ui/card";
import { Field, controlClasses } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removePastResults, savePastResults, uploadPastResults } from "@/lib/actions/past-results";
import { LEVELS } from "@/lib/club";
import { formatDate } from "@/lib/dates";

import { pastWords } from "@/words/past-results";

type Destination = { clubId: string; social?: { id: string; name: string } };

type Schemas = components["schemas"];
type Summary = Schemas["PastResultsSummary"];

export function PastResultsUploadForm({ clubId, social }: Destination): ReactNode {
  return (
    <form action={uploadPastResults} className="flex flex-col gap-3">
      <input type="hidden" name="clubId" value={clubId} />
      {social && <input type="hidden" name="socialId" value={social.id} />}
      {/* Up to 1 MB: the API's limit, PastResultsWorkbook.MaxBytes. */}
      <Field id="past-results-file" label={uploadWords.file} hint={uploadWords.fileHint}>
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
      <SubmitButton pendingLabel={uploadWords.reading} className="md:self-start">
        {uploadWords.check}
      </SubmitButton>
    </form>
  );
}

function WhatWasRead({ summary, newNames }: { summary: Summary; newNames: string }): ReactNode {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        {summary.counted === 0
          ? uploadWords.unreadable
          : uploadWords.read({ total: summary.counted, from: formatDate(summary.from!), to: formatDate(summary.to!) })}
      </p>
      {summary.names > 0 && (
        <p className="text-fg-muted">
          {uploadWords.matched(summary.matched)}
          {summary.newNames.length > 0 && ` ${uploadWords.newCount({ total: summary.newNames.length, description: newNames })}`}
        </p>
      )}
      {summary.refused.length > 0 && (
        <details>
          <summary className="cursor-pointer">{uploadWords.skipped(summary.refused.length)}</summary>
          <ul className="mt-2 list-disc pl-5">
            {summary.refused.map((row) => (
              <li key={`${row.sheet}-${row.row}`}>{uploadWords.row(row)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

const describePlayer = ({ email, level }: Schemas["PastResultNamePlayer"]): string =>
  [email ?? uploadWords.unclaimed, level === null ? uploadWords.noLevel : uploadWords.rated(level)].join(" · ");

function SharedNamePicks({ shared }: { shared: Schemas["SharedPastResultName"][] }): ReactNode {
  return (
    <div className="flex flex-col gap-4">
      {shared.map((name, i) => (
        <fieldset key={name.name} className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">{uploadWords.which(name.name)}</legend>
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

function NewNameLevels({ names }: { names: string[] }): ReactNode {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">{uploadWords.players}</legend>
      <p className="text-sm text-fg-muted">{uploadWords.playerHelp}</p>
      <ul className="flex flex-col divide-y divide-border">
        {names.map((name, i) => (
          <li key={name} className="flex flex-col gap-1 py-2">
            <input type="hidden" name="newName" value={name} />
            <label htmlFor={`new-level-${i}`} className="text-sm font-medium wrap-anywhere">
              {name}
            </label>
            <Select id={`new-level-${i}`} name="level" defaultValue="">
              <option value="">{uploadWords.levelEmpty}</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {uploadWords.level(level)}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

export function PastResultsPreview({
  clubId,
  social,
  preview,
  replaces,
}: Destination & { preview: Summary; replaces: boolean }): ReactNode {
  return (
    <Card title={uploadWords.checkTitle}>
      <WhatWasRead summary={preview} newNames={uploadWords.newNames} />
      <form action={savePastResults} className="mt-4 flex flex-col gap-4">
        <input type="hidden" name="clubId" value={clubId} />
        {social && <input type="hidden" name="socialId" value={social.id} />}
        <input type="hidden" name="uploadId" value={preview.id} />
        {preview.sharedNames.length > 0 && (
          <>
            <p className="text-sm text-fg-muted">{uploadWords.shared}</p>
            <SharedNamePicks shared={preview.sharedNames} />
          </>
        )}
        {preview.newNames.length > 0 && <NewNameLevels names={preview.newNames} />}
        <p className="text-sm text-fg-muted">
          {social ? pastWords.save({ name: social.name, replaces }) : replaces ? pastWords.replaceClub : uploadWords.countHint}
        </p>
        <SubmitButton pendingLabel={uploadWords.saving} className="md:self-start">
          {uploadWords.saveResults}
        </SubmitButton>
      </form>
      <form action={removePastResults} className="mt-3">
        <input type="hidden" name="clubId" value={clubId} />
        {social && <input type="hidden" name="socialId" value={social.id} />}
        <input type="hidden" name="uploadId" value={preview.id} />
        <SubmitButton variant="secondary" pendingLabel={uploadWords.discarding}>
          {uploadWords.discard}
        </SubmitButton>
      </form>
    </Card>
  );
}

export function PastResultsSaved({ clubId, social, saved }: Destination & { saved: Summary | null }): ReactNode {
  return (
    <Card title={uploadWords.saved}>
      {saved ? (
        <>
          <WhatWasRead summary={saved} newNames={uploadWords.former} />
          {saved.sharedNames.length > 0 && (
            <div className="mt-3 text-sm">
              <p className="text-fg-muted">{uploadWords.ambiguous}</p>
              <ul className="list-disc pl-5">
                {saved.sharedNames.map(({ name }) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4">
            <Sheet title={social ? pastWords.remove(social.name) : uploadWords.removeTitle} trigger={uploadWords.removeResults}>
              <p className="text-fg-muted">{uploadWords.removeHint}</p>
              <form action={removePastResults}>
                <input type="hidden" name="clubId" value={clubId} />
                {social && <input type="hidden" name="socialId" value={social.id} />}
                <input type="hidden" name="uploadId" value={saved.id} />
                <input type="hidden" name="saved" value="true" />
                <SubmitButton variant="danger" fullWidth pendingLabel={uploadWords.removing}>
                  {uploadWords.removeResults}
                </SubmitButton>
              </form>
            </Sheet>
          </div>
        </>
      ) : (
        <p className="text-sm text-fg-muted">{social ? pastWords.empty(social.name) : uploadWords.none}</p>
      )}
    </Card>
  );
}
