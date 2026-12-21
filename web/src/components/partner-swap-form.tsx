"use client";

import { useId, useState } from "react";
import { useScripted } from "@/components/use-scripted";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { changePartner } from "@/lib/actions/leagues";

export interface SwapPlayer {
  playerId: string;
  name: string;
  gender: "Male" | "Female" | null;
}

/** Someone who could be the new partner: in the League without a partner, or a member of the Club who joins it. */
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
 * A doubles Team's partner changes: who leaves, unless the form is for them already (their request, or their leaving
 * at the close), and when. Now, the new partner plays the Team's Games still to play; at the close, the Team plays on
 * with subs until then. In mixed doubles, a new partner of the same gender as the one who stays gets the warning
 * pairing gives, not a refusal.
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
  /** The Player leaving, when the form is for them; otherwise the Manager picks. */
  leaving?: string;
  candidates: SwapCandidate[];
  mixed: boolean;
  atClose: AtClose;
  returnTo?: "close";
}) {
  const [leavingId, setLeavingId] = useState(leaving ?? "");
  const [when, setWhen] = useState<"now" | "close">("now");
  const [newId, setNewId] = useState("");
  // One per form: the same Team's sheet can be on the page twice, on its row and on a request to leave.
  const scripted = useScripted();
  const pickerId = useId();
  const leaver = players.find((player) => player.playerId === leavingId);
  const stayer = players.find((player) => player.playerId !== leavingId);
  const newPartner = candidates.find((candidate) => candidate.playerId === newId);
  const sameGender = mixed && leaver && newPartner?.gender != null && newPartner.gender === stayer?.gender;
  const label = (candidate: SwapCandidate) =>
    [
      candidate.name,
      mixed && candidate.gender ? `(${candidate.gender === "Male" ? "man" : "woman"})` : null,
      candidate.email ? `· ${candidate.email}` : null,
    ]
      .filter(Boolean)
      .join(" ");
  const inLeague = candidates.filter((candidate) => candidate.inLeague);
  const inClub = candidates.filter((candidate) => !candidate.inLeague);

  return (
    <form action={changePartner} className="flex flex-col gap-4">
      <input type="hidden" name="leagueId" value={leagueId} />
      <input type="hidden" name="teamId" value={teamId} />
      {atClose === null && <input type="hidden" name="when" value="now" />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

      {leaving ? (
        <input type="hidden" name="leavingPlayerId" value={leaving} />
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Who&apos;s leaving {teamName}?</legend>
          {players.map((player) => (
            <label key={player.playerId} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="leavingPlayerId"
                value={player.playerId}
                checked={leavingId === player.playerId}
                onChange={() => setLeavingId(player.playerId)}
                required
                className="size-5 accent-[var(--color-accent)]"
              />
              <span className="font-medium">{player.name}</span>
            </label>
          ))}
        </fieldset>
      )}

      {atClose !== null && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">When?</legend>
          <label className="flex items-start gap-3">
            <input
              type="radio"
              name="when"
              value="now"
              checked={when === "now"}
              onChange={() => setWhen("now")}
              className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
            />
            <span>
              <span className="block font-medium">Now</span>
              <span className="block text-sm text-fg-muted">The new partner plays the team&apos;s games still to play.</span>
            </span>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="radio"
              name="when"
              value="close"
              checked={when === "close"}
              onChange={() => setWhen("close")}
              disabled={atClose !== "allowed"}
              className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
            />
            <span>
              <span className="block font-medium">At the close</span>
              <span className="block text-sm text-fg-muted">
                {atClose === "allowed"
                  ? "They play on, with subs when they need them. You name the new partner before you close the Stage."
                  : atClose === "subs-off"
                    ? "Not while subs are off: the team couldn't play on without a partner."
                    : "Not on the league's last Stage: nobody would play after it."}
              </span>
            </span>
          </label>
        </fieldset>
      )}

      {when === "now" && (
        <Field
          id={pickerId}
          label={!scripted && atClose === "allowed" ? "New partner (only for a swap now)" : "New partner"}
          hint="Anyone in the club who isn't in a team or a request to join. Someone new joins the league."
        >
          {(control) => (
            <Select
              {...control}
              name="newPlayerId"
              required={scripted || atClose !== "allowed"}
              value={newId}
              onChange={(event) => setNewId(event.target.value)}
            >
              <option value="" disabled>
                Pick a player…
              </option>
              {inLeague.length > 0 && (
                <optgroup label="In the league, no partner yet">
                  {inLeague.map((candidate) => (
                    <option key={candidate.playerId} value={candidate.playerId}>
                      {label(candidate)}
                    </option>
                  ))}
                </optgroup>
              )}
              {inClub.length > 0 && (
                <optgroup label="Club members">
                  {inClub.map((candidate) => (
                    <option key={candidate.playerId} value={candidate.playerId}>
                      {label(candidate)}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          )}
        </Field>
      )}
      <p role="status" className="text-sm text-fg-muted">
        {when === "now" &&
          sameGender &&
          "Both are the same gender. A mixed doubles team is usually a man and a woman, but you can still swap them in."}
      </p>

      <SubmitButton fullWidth pendingLabel="Saving…">
        {!scripted && atClose === "allowed"
          ? "Save partner change"
          : when === "now"
            ? "Swap in the new partner"
            : `Save: ${leaver?.name ?? "they"} leaves at the close`}
      </SubmitButton>
    </form>
  );
}
