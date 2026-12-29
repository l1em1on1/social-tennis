"use client";

import { useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { setGuestCredit } from "@/lib/actions/guest-results";
import type { components } from "@/lib/api/schema";
import { courtLabel } from "@/lib/social";
import { formatDate } from "@/lib/dates";
import { guestWords as words } from "@/words/guest-results";

type Result = components["schemas"]["GuestResult"];

const keyOf = (game: Result): string => `${game.gameId}:${game.place}`;

function Summary({ game }: { game: Result }): ReactNode {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
      <span className="flex justify-between gap-2 font-bold">
        <span>{game.guestName ?? words.forgotten}</span>
        <span className="font-mono">
          {game.gamesFor}–{game.gamesAgainst}
        </span>
      </span>
      <span className="text-sm">
        {formatDate(game.date)} · {game.social}
      </span>
      <span className="text-sm text-fg-muted">{words.game(game.round, courtLabel(game), game.place)}</span>
    </span>
  );
}

export function GuestResults({
  clubId,
  playerId,
  name,
  games,
  undo,
  former,
}: {
  clubId: string;
  playerId: string;
  name: string;
  games: Result[];
  undo: boolean;
  former: boolean;
}): ReactNode {
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = games.filter((game) => selected.includes(keyOf(game)));
  return (
    <>
      <ul className="divide-y divide-border">
        {games.map((game) => {
          const key = keyOf(game);
          return (
            <li key={key}>
              <label className="flex items-center gap-3 py-3">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--color-accent)]"
                  checked={selected.includes(key)}
                  onChange={(event) => setSelected(event.target.checked ? [...selected, key] : selected.filter((id) => id !== key))}
                />
                <Summary game={game} />
              </label>
            </li>
          );
        })}
      </ul>
      {chosen.length > 0 && (
        <Sheet title={words.confirm(name, undo)} trigger={words.review} triggerClassName="mt-3 w-full">
          <form action={setGuestCredit} className="flex flex-col gap-4">
            <input type="hidden" name="clubId" value={clubId} />
            <input type="hidden" name="playerId" value={playerId} />
            <input type="hidden" name="mode" value={undo ? "undo" : "link"} />
            {former && <input type="hidden" name="former" value="1" />}
            {chosen.map((game) => (
              <div key={keyOf(game)}>
                <input type="hidden" name="result" value={keyOf(game)} />
                <Summary game={game} />
              </div>
            ))}
            <SubmitButton fullWidth pendingLabel={words.saving}>
              {undo ? words.undo : words.link}
            </SubmitButton>
          </form>
        </Sheet>
      )}
    </>
  );
}
