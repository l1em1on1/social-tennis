import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { components } from "@/lib/api/schema";
import { bySimilarity } from "@/lib/similar-names";
import { nameMatchWords } from "@/words/past-upload";

type NamedPlayer = components["schemas"]["PastResultNamePlayer"];

/** Opens the sheet that asks who a name from Past results is. */
export function AlreadyAMember({ name, onClick }: { name: string; onClick: () => void }): ReactNode {
  return (
    <Button variant="ghost" aria-haspopup="dialog" aria-label={nameMatchWords.alreadyLabel(name)} className="self-start" onClick={onClick}>
      {nameMatchWords.already}
    </Button>
  );
}

/** For one sheet that every name shares: the list is everyone in the club. */
export function MemberPick({ name, players, picked = "" }: { name: string; players: NamedPlayer[]; picked?: string }): ReactNode {
  return (
    <Field id="member-pick" label={nameMatchWords.member}>
      {(control) => (
        <Select {...control} name="memberId" required defaultValue={picked}>
          <option value="" disabled>
            {nameMatchWords.pick}
          </option>
          <PlayerOptions name={name} players={players} />
        </Select>
      )}
    </Field>
  );
}

function PlayerOptions({ name, players }: { name: string; players: NamedPlayer[] }): ReactNode {
  const { similar, others } = bySimilarity(name, players);
  return (
    <>
      <PlayerGroup label={nameMatchWords.similar} players={similar} />
      <PlayerGroup label={similar.length > 0 ? nameMatchWords.others : nameMatchWords.everyone} players={others} />
    </>
  );
}

function PlayerGroup({ label, players }: { label: string; players: NamedPlayer[] }): ReactNode {
  return (
    players.length > 0 && (
      <optgroup label={label}>
        {players.map((player) => (
          <option key={player.playerId} value={player.playerId}>
            {nameMatchWords.player(player)}
          </option>
        ))}
      </optgroup>
    )
  );
}
