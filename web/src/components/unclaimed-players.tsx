"use client";

import type { ReactNode } from "react";
import { PlayerOptions } from "@/components/player-options";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Select } from "@/components/ui/select";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { claimUnclaimedPlayer, linkUnclaimedPlayer } from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { clubRatingsWords } from "@/words/club-ratings";
import { memberWords } from "@/words/members";
import { nameMatchWords } from "@/words/past-upload";

type Schemas = components["schemas"];
type Unclaimed = Schemas["UnclaimedPlayer"];

/** For the Club's managers alone. */
export function UnclaimedPlayers({
  clubId,
  players,
  members,
}: {
  clubId: string;
  players: Unclaimed[];
  members: Schemas["PastResultNamePlayer"][];
}): ReactNode {
  const { dialogRef, chosen, open } = useSheetFor<Unclaimed>();
  return (
    <Card title={memberWords.unclaimed}>
      <p className="mb-3 text-sm text-fg-muted">{memberWords.pastHint}</p>
      <ul aria-label={memberWords.pastPlayers} className="-my-2 divide-y divide-border">
        {players.map((player) => (
          <li key={player.playerId} className="flex flex-col gap-2 py-3">
            <p>
              <span className="font-medium">{player.name}</span>
              <span className="text-sm text-fg-muted">
                {" · "}
                {describe(player)}
              </span>
            </p>
            <form action={claimUnclaimedPlayer} className="flex flex-col gap-2 md:flex-row md:items-end">
              <HiddenFields fields={{ clubId, playerId: player.playerId, name: player.name }} />
              <div className="md:flex-1">
                <Field id={`claim-${player.playerId}`} label={memberWords.email(player.name)}>
                  {(control) => <Input {...control} type="email" name="email" required autoComplete="off" />}
                </Field>
              </div>
              <SubmitButton variant="secondary" pendingLabel={memberWords.giving}>
                {memberWords.give}
              </SubmitButton>
            </form>
            {members.length > 0 && (
              <Button
                variant="ghost"
                aria-haspopup="dialog"
                aria-label={memberWords.linkLabel(player.name)}
                className="self-start"
                onClick={() => open(player)}
              >
                {memberWords.link}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {chosen && (
        <SheetDialog dialogRef={dialogRef} title={nameMatchWords.who(chosen.name)}>
          <p className="text-fg-muted">{memberWords.linkHint(chosen.name)}</p>
          <form key={chosen.playerId} action={linkUnclaimedPlayer} className="flex flex-col gap-4">
            <HiddenFields fields={{ clubId, playerId: chosen.playerId, name: chosen.name }} />
            <Field id="link-member" label={memberWords.linkMember}>
              {(control) => (
                <Select {...control} name="memberId" required defaultValue="">
                  <option value="" disabled>
                    {memberWords.linkPick}
                  </option>
                  <PlayerOptions name={chosen.name} players={members} />
                </Select>
              )}
            </Field>
            <SubmitButton fullWidth pendingLabel={memberWords.linking}>
              {memberWords.linkSubmit}
            </SubmitButton>
          </form>
        </SheetDialog>
      )}
    </Card>
  );
}

const describe = ({ level, doublesRating, singlesRating }: Unclaimed): string =>
  [
    clubRatingsWords.level(level),
    doublesRating === null ? null : memberWords.ratings.doubles(doublesRating),
    singlesRating === null ? null : memberWords.ratings.singles(singlesRating),
  ]
    .filter(Boolean)
    .join(" · ");
