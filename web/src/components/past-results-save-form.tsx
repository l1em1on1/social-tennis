"use client";

import { useState, type ReactNode } from "react";
import { AlreadyAMember, MemberPick } from "@/components/member-pick";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Select } from "@/components/ui/select";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { savePastResults } from "@/lib/actions/past-results";
import type { components } from "@/lib/api/schema";
import { LEVELS } from "@/lib/club";
import { pastWords } from "@/words/past-results";
import { nameMatchWords, uploadWords } from "@/words/past-upload";

type Schemas = components["schemas"];
type NamedPlayer = Schemas["PastResultNamePlayer"];

interface PreviewToSave extends Pick<Schemas["GetPastResultsResponse"], "players" | "earlierPicks"> {
  clubId: string;
  social?: { id: string; name: string };
  preview: Schemas["PastResultsSummary"];
  replaces: boolean;
}

const describePlayer = ({ email, level }: NamedPlayer): string =>
  [email ?? uploadWords.unclaimed, level === null ? uploadWords.noLevel : uploadWords.rated(level)].join(" · ");

function SharedNamePick({
  shared: { name, players },
  index,
  pick,
  onPick,
}: {
  shared: Schemas["SharedPastResultName"];
  index: number;
  pick: string | undefined;
  onPick: (playerId: string) => void;
}): ReactNode {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold">{uploadWords.which(name)}</legend>
      <input type="hidden" name={`name-${index}`} value={name} />
      {players.map((player) => (
        <label key={player.playerId} className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="radio"
            name={`pick-${index}`}
            value={player.playerId}
            checked={player.playerId === pick}
            // React resets a form once its action finishes, a refused save's too, and a radio goes back to its default.
            ref={(radio) => {
              if (radio) radio.defaultChecked = player.playerId === pick;
            }}
            onChange={() => onPick(player.playerId)}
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
  );
}

/** Its fields are numbered: the shared names, then the new ones. */
export function PastResultsSaveForm({ clubId, social, preview, players, earlierPicks, replaces }: PreviewToSave): ReactNode {
  const shared = preview.sharedNames;
  // Only what's changed here, apart from the sheet, which is one for every name. A refused save keeps this form and may
  // bring new earlier picks.
  const [changed, setChanged] = useState<ReadonlyMap<string, string>>(new Map());
  const pickedId = (name: string): string | undefined =>
    changed.get(keyOf(name)) ?? earlierPicks.find((pick) => keyOf(pick.name) === keyOf(name))?.playerId;
  const { dialogRef, chosen, open } = useSheetFor<string>();
  // Someone who has left the club since isn't there to pick.
  const pickFor = (name: string): NamedPlayer | undefined => players.find(({ playerId }) => playerId === pickedId(name));
  const setPick = (name: string, playerId: string): void => setChanged((before) => new Map(before).set(keyOf(name), playerId));
  return (
    <>
      <form action={savePastResults} className="mt-4 flex flex-col gap-4">
        <HiddenFields fields={{ clubId, uploadId: preview.id, ...(social && { socialId: social.id }) }} />
        {shared.length > 0 && (
          <>
            <p className="text-sm text-fg-muted">{uploadWords.shared}</p>
            <div className="flex flex-col gap-4">
              {shared.map((name, i) => (
                <SharedNamePick
                  key={name.name}
                  shared={name}
                  index={i}
                  pick={pickedId(name.name)}
                  onPick={(playerId) => setPick(name.name, playerId)}
                />
              ))}
            </div>
          </>
        )}
        {preview.newNames.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">{uploadWords.players}</legend>
            <p className="text-sm text-fg-muted">{uploadWords.playerHelp}</p>
            <ul aria-label={uploadWords.players} className="flex flex-col divide-y divide-border">
              {preview.newNames.map((name, i) => (
                <NewName
                  key={name}
                  name={name}
                  index={shared.length + i}
                  pick={pickFor(name)}
                  onAsk={players.length > 0 ? () => open(name) : undefined}
                />
              ))}
            </ul>
          </fieldset>
        )}
        <p className="text-sm text-fg-muted">
          {social ? pastWords.save({ name: social.name, replaces }) : replaces ? pastWords.replaceClub : uploadWords.countHint}
        </p>
        <SubmitButton pendingLabel={uploadWords.saving} className="md:self-start">
          {uploadWords.saveResults}
        </SubmitButton>
      </form>
      {chosen !== null && (
        <SheetDialog dialogRef={dialogRef} title={nameMatchWords.who(chosen)}>
          <p className="text-fg-muted">{uploadWords.whoHint(chosen)}</p>
          <form
            key={`${chosen}-${pickFor(chosen)?.playerId}`}
            onSubmit={(event) => {
              event.preventDefault();
              setPick(chosen, String(new FormData(event.currentTarget).get("memberId")));
            }}
            className="flex flex-col gap-4"
          >
            <MemberPick name={chosen} players={players} picked={pickFor(chosen)?.playerId} />
            <Button type="submit" fullWidth>
              {nameMatchWords.same}
            </Button>
          </form>
          {pickFor(chosen) && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setPick(chosen, "");
              }}
            >
              <Button type="submit" variant="ghost" fullWidth>
                {uploadWords.someoneNew}
              </Button>
            </form>
          )}
        </SheetDialog>
      )}
    </>
  );
}

/** As the API matches names. */
const keyOf = (name: string): string => name.toLowerCase();

function NewName({
  name,
  index,
  pick,
  onAsk,
}: {
  name: string;
  index: number;
  pick: NamedPlayer | undefined;
  onAsk: (() => void) | undefined;
}): ReactNode {
  const [level, setLevel] = useState("");
  return (
    <li className="flex flex-col gap-2 py-3">
      <input type="hidden" name={`name-${index}`} value={name} />
      {pick ? (
        <>
          <input type="hidden" name={`pick-${index}`} value={pick.playerId} />
          <p className="wrap-anywhere">
            <span className="font-medium">{name}</span> <span className="text-fg-muted">{uploadWords.is(nameMatchWords.player(pick))}</span>
          </p>
          <Button variant="ghost" aria-haspopup="dialog" aria-label={uploadWords.changeLabel(name)} className="self-start" onClick={onAsk}>
            {uploadWords.change}
          </Button>
        </>
      ) : (
        <>
          <Field id={`new-level-${index}`} label={nameMatchWords.levelOf(name)}>
            {(control) => (
              <Select {...control} name={`level-${index}`} value={level} onChange={(event) => setLevel(event.target.value)}>
                <option value="">{uploadWords.levelEmpty}</option>
                {LEVELS.map((offered) => (
                  <option key={offered} value={offered}>
                    {uploadWords.level(offered)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {onAsk && <AlreadyAMember name={name} onClick={onAsk} />}
        </>
      )}
    </li>
  );
}
