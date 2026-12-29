import { switcherWords } from "@/words/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { switchActingPlayer } from "@/lib/actions/players";
import type { PlayerSummary, Viewer } from "@/lib/viewer";

const firstName = (player: PlayerSummary): string => player.name.trim().split(/\s+/)[0];

/** All of it where another of the login's Players shares the first. */
function shortName(player: PlayerSummary, players: PlayerSummary[]): string {
  const shared = players.some((other) => other.id !== player.id && firstName(other).toLowerCase() === firstName(player).toLowerCase());
  return shared ? player.name : firstName(player);
}

/** By first name: a login's Players are usually one family. */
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
      <span className="text-xs font-normal whitespace-nowrap text-fg-muted">{switcherWords.playingAs} </span>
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
      title={switcherWords.title}
      trigger={
        <>
          {label}
          <span className="sr-only">{switcherWords.switchPlayer}</span>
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
                  {current && <Badge tone="accent">{switcherWords.current}</Badge>}
                </SubmitButton>
              </form>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
