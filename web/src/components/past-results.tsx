import { uploadWords } from "@/words/past-upload";
import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { PastResultsSaveForm } from "@/components/past-results-save-form";
import { Card } from "@/components/ui/card";
import { Field, controlClasses } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removePastResults, uploadPastResults } from "@/lib/actions/past-results";
import { formatDate } from "@/lib/dates";

import { pastWords } from "@/words/past-results";

type Destination = { clubId: string; social?: { id: string; name: string } };

type Schemas = components["schemas"];
type Summary = Schemas["PastResultsSummary"];
type Past = Schemas["GetPastResultsResponse"];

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

export function PastResultsPreview({
  clubId,
  social,
  preview,
  players,
  earlierPicks,
  replaces,
}: Destination & Pick<Past, "players" | "earlierPicks"> & { preview: Summary; replaces: boolean }): ReactNode {
  return (
    <Card title={uploadWords.checkTitle}>
      <WhatWasRead summary={preview} newNames={uploadWords.newNames} />
      <PastResultsSaveForm
        key={preview.id}
        clubId={clubId}
        social={social}
        preview={preview}
        players={players}
        earlierPicks={earlierPicks}
        replaces={replaces}
      />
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
