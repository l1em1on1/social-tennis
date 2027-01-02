import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { bySimilarity } from "@/lib/similar-names";
import { nameMatchWords as words } from "@/words/past-upload";

type NamedPlayer = components["schemas"]["PastResultNamePlayer"];

/** For a Select that asks who a name from Past results is. */
export function PlayerOptions({ name, players }: { name: string; players: NamedPlayer[] }): ReactNode {
  const { similar, others } = bySimilarity(name, players);
  return (
    <>
      <PlayerGroup label={words.similar} players={similar} />
      <PlayerGroup label={similar.length > 0 ? words.others : words.everyone} players={others} />
    </>
  );
}

function PlayerGroup({ label, players }: { label: string; players: NamedPlayer[] }): ReactNode {
  return (
    players.length > 0 && (
      <optgroup label={label}>
        {players.map((player) => (
          <option key={player.playerId} value={player.playerId}>
            {words.player(player)}
          </option>
        ))}
      </optgroup>
    )
  );
}
