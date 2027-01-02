"use client";
import { partnerWords } from "@/words/league-partners";

import { useState, type ReactNode } from "react";
import { NewPartner, type When, WhenTheyLeave, WhoLeaves } from "@/components/partner-swap-sections";
import { SubmitButton } from "@/components/ui/submit-button";
import { changePartner } from "@/lib/actions/league-withdrawals";
import { keepEntries } from "@/lib/keep-entries";

export interface SwapPlayer {
  playerId: string;
  name: string;
  gender: "Male" | "Female" | null;
}

export interface SwapCandidate extends SwapPlayer {
  inLeague: boolean;
  /** Shown to a manager of the Club, as two members can share a name. */
  email?: string | null;
}

/**
 * Whether "at the close" is on offer: "allowed", or why not ("subs-off": the Team couldn't play on without a partner;
 * "last-stage": nobody would play after it). Null once a partner leaves at the close already: the form names their
 * replacement now.
 */
export type AtClose = "allowed" | "subs-off" | "last-stage" | null;

/**
 * Now, the new partner plays the Team's Games still to play; at the close, the
 * Team plays on with subs until then. In mixed doubles, a new partner of the
 * same gender as the one who stays gets the warning pairing gives, not a
 * refusal.
 */
export function PartnerSwapForm({
  leagueId,
  teamId,
  teamName,
  players,
  leaving,
  candidates,
  mixed,
  atClose,
  returnTo,
}: {
  leagueId: string;
  teamId: string;
  teamName: string;
  players: SwapPlayer[];
  /** When the form is for them; otherwise the Manager picks. */
  leaving?: string;
  candidates: SwapCandidate[];
  mixed: boolean;
  atClose: AtClose;
  returnTo?: "close";
}): ReactNode {
  const [leavingId, setLeavingId] = useState(leaving ?? "");
  const [when, setWhen] = useState<When>("now");
  const [newId, setNewId] = useState("");
  const leaver = players.find((player) => player.playerId === leavingId);
  const stayer = players.find((player) => player.playerId !== leavingId);
  const newPartner = candidates.find((candidate) => candidate.playerId === newId);
  const sameGender = mixed && leaver && newPartner?.gender != null && newPartner.gender === stayer?.gender;

  return (
    <form action={changePartner} onReset={keepEntries} className="flex flex-col gap-4">
      <input type="hidden" name="leagueId" value={leagueId} />
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="when" value={when} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

      {leaving ? (
        <input type="hidden" name="leavingPlayerId" value={leaving} />
      ) : (
        <WhoLeaves teamName={teamName} players={players} leavingId={leavingId} onChange={setLeavingId} />
      )}

      {atClose !== null && <WhenTheyLeave when={when} atClose={atClose} onChange={setWhen} />}

      {when === "now" && <NewPartner candidates={candidates} mixed={mixed} newId={newId} onChange={setNewId} />}
      <p role="status" className="text-sm text-fg-muted">
        {when === "now" && sameGender && partnerWords.mixed}
      </p>

      <SubmitButton fullWidth pendingLabel={partnerWords.saving}>
        {when === "now" ? partnerWords.submit : partnerWords.saveLater(leaver?.name)}
      </SubmitButton>
    </form>
  );
}
