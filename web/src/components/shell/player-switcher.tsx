import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { switchActingPlayer } from "@/lib/actions/players";
import type { PlayerSummary, Viewer } from "@/lib/viewer";

/** The first word of the Player's name, which is what fits. */
const firstName = (player: PlayerSummary): string => player.name.trim().split(/\s+/)[0];

/** A Player's first name, or all of it where another of the login's Players shares the first. */
function shortName(player: PlayerSummary, players: PlayerSummary[]): string {
  const shared = players.some((other) => other.id !== player.id && firstName(other).toLowerCase() === firstName(player).toLowerCase());
  return shared ? player.name : firstName(player);
}

/**
 * "Playing as" control in the shell header, by first name: a login's Players
 * are usually one family. A User holding one Player sees just the name; a User holding several opens a sheet and picks one. Each
 * choice posts to a server action.
 */
export function PlayerSwitcher({ viewer }: { viewer: Viewer }): ReactNode {
  const { actingPlayer, players } = viewer;
  if (!actingPlayer) {
    return null;
  }

  // The accessible name is the visible text ("Playing as Alex"), so voice-control users can say what they see
  // (WCAG 2.5.3, label in name).
  // The header is tight: a long name is cut short, in full on hover.
  const label = (
    <span className="flex max-w-full min-w-0 flex-col items-end leading-tight">
      <span className="text-xs font-normal whitespace-nowrap text-fg-muted">Playing as </span>
      <span data-testid="acting-player" title={actingPlayer.name} className="block max-w-full truncate md:max-w-40">
        {shortName(actingPlayer, players)}
      </span>
    </span>
  );

  if (players.length === 1) {
    return <div className="min-w-0 text-sm font-semibold on-court">{label}</div>;
  }

  return (
    <Sheet
      title="Play as"
      trigger={
        <>
          {label}
          <span className="sr-only">, switch player</span>
        </>
      }
      triggerVariant="ghost"
      // On the court: the sheet it opens keeps the page's colours. Its padding is marked important to win over the
      // Button's own, which leaves "Playing as" too little room on a phone.
      triggerClassName="min-w-0 px-1! text-sm on-court"
    >
      <ul className="flex flex-col gap-4">
        {players.map((player) => {
          const current = player.id === actingPlayer.id;
          return (
            <li key={player.id}>
              <form action={switchActingPlayer}>
                <input type="hidden" name="playerId" value={player.id} />
                <SubmitButton aria-pressed={current} variant={current ? "primary" : "secondary"} fullWidth className="justify-between">
                  {player.name}
                  {current && <Badge tone="accent">Current</Badge>}
                </SubmitButton>
              </form>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
