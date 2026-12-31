// For `PartnerSwapForm` alone, so not an entry of its own ("use client").
import { useId, type ReactNode } from "react";
import { leagueManagerWords } from "@/words/league-management";
import { partnerWords } from "@/words/league-partners";
import type { AtClose, SwapCandidate, SwapPlayer } from "@/components/partner-swap-form";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";

export type When = "now" | "close";

export function WhoLeaves({
  teamName,
  players,
  leavingId,
  onChange,
}: {
  teamName: string;
  players: SwapPlayer[];
  leavingId: string;
  onChange: (playerId: string) => void;
}): ReactNode {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{partnerWords.who(teamName)}</legend>
      {players.map((player) => (
        <label key={player.playerId} className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="leavingPlayerId"
            value={player.playerId}
            checked={leavingId === player.playerId}
            onChange={() => onChange(player.playerId)}
            required
            className="size-5 accent-[var(--color-accent)]"
          />
          <span className="font-medium">{player.name}</span>
        </label>
      ))}
    </fieldset>
  );
}

function WhenOption({
  value,
  title,
  chosen,
  disabled = false,
  onChange,
  children,
}: {
  value: When;
  title: string;
  chosen: When;
  disabled?: boolean;
  onChange: (when: When) => void;
  children: ReactNode;
}): ReactNode {
  return (
    <label className="flex items-start gap-3">
      <input
        type="radio"
        name="whenChoice"
        value={value}
        checked={chosen === value}
        onChange={() => onChange(value)}
        disabled={disabled}
        className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
      />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-fg-muted">{children}</span>
      </span>
    </label>
  );
}

const AT_CLOSE: Record<NonNullable<AtClose>, string> = {
  allowed: partnerWords.later,
  "subs-off": partnerWords.noSubs,
  "last-stage": partnerWords.last,
};

export function WhenTheyLeave({
  when,
  atClose,
  onChange,
}: {
  when: When;
  atClose: NonNullable<AtClose>;
  onChange: (when: When) => void;
}): ReactNode {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{partnerWords.when}</legend>
      <WhenOption value="now" title={partnerWords.now} chosen={when} onChange={onChange}>
        {partnerWords.immediate}
      </WhenOption>
      <WhenOption value="close" title={partnerWords.close} chosen={when} disabled={atClose !== "allowed"} onChange={onChange}>
        {AT_CLOSE[atClose]}
      </WhenOption>
    </fieldset>
  );
}

function describeCandidate(candidate: SwapCandidate, mixed: boolean): string {
  return [
    candidate.name,
    mixed && candidate.gender ? `(${candidate.gender === "Male" ? leagueManagerWords.man : leagueManagerWords.woman})` : null,
    candidate.email ? `· ${candidate.email}` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

function CandidateGroup({ label, candidates, mixed }: { label: string; candidates: SwapCandidate[]; mixed: boolean }): ReactNode {
  if (candidates.length === 0) return null;
  return (
    <optgroup label={label}>
      {candidates.map((candidate) => (
        <option key={candidate.playerId} value={candidate.playerId}>
          {describeCandidate(candidate, mixed)}
        </option>
      ))}
    </optgroup>
  );
}

export function NewPartner({
  candidates,
  mixed,
  newId,
  onChange,
}: {
  candidates: SwapCandidate[];
  mixed: boolean;
  newId: string;
  onChange: (playerId: string) => void;
}): ReactNode {
  // One per form: the same Team's sheet can be on the page twice, on its row and on a request to leave.
  const id = useId();
  return (
    <Field id={id} label={partnerWords.newPartner} hint={partnerWords.hint}>
      {(control) => (
        <Select {...control} name="newPlayerId" required value={newId} onChange={(event) => onChange(event.target.value)}>
          <option value="" disabled>
            {partnerWords.pick}
          </option>
          <CandidateGroup label={partnerWords.unpaired} candidates={candidates.filter((candidate) => candidate.inLeague)} mixed={mixed} />
          <CandidateGroup label={partnerWords.members} candidates={candidates.filter((candidate) => !candidate.inLeague)} mixed={mixed} />
        </Select>
      )}
    </Field>
  );
}
