import type { ReactNode } from "react";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { leaveClub } from "@/lib/actions/players";
import type { PlayerSummary } from "@/lib/viewer";
import { profileWords } from "@/words/profiles";

type PlayerClub = PlayerSummary["clubs"][number];

const { clubs: words } = profileWords;

/** Behind a sheet: coming back means asking a Manager again. */
function LeaveClub({ player, club }: { player: PlayerSummary; club: PlayerClub }): ReactNode {
  return (
    <Sheet title={words.leave.title(club.name)} triggerIcon="leave" triggerWord={words.leave.word} trigger={words.leave.trigger(club.name)}>
      <p className="text-fg-muted">{words.leave.warning({ player: player.name, club: club.name })}</p>
      <form action={leaveClub}>
        <HiddenFields fields={{ clubId: club.id, playerId: player.id }} />
        <SubmitButton variant="danger" fullWidth pendingLabel={words.leave.pending}>
          {words.leave.submit}
        </SubmitButton>
      </form>
    </Sheet>
  );
}

function CancelRequest({ player, club }: { player: PlayerSummary; club: PlayerClub }): ReactNode {
  return (
    <form action={leaveClub}>
      <HiddenFields fields={{ clubId: club.id, playerId: player.id }} />
      <SubmitButton variant="secondary" pendingLabel={words.cancel.pending} aria-label={words.cancel.label(club.name)}>
        {words.cancel.submit}
      </SubmitButton>
    </form>
  );
}

/** Each Club gives its own Level, so it's said beside the Club. */
const standing = ({ name, approved, level }: PlayerClub): string =>
  [approved ? words.memberOf(name) : words.waitingFor(name), level === null ? null : words.level(level)].filter(Boolean).join(" · ");

/** The Clubs one of the User's Players is in or has asked to join, and the way out of each. */
export function ProfileClubs({ player }: { player: PlayerSummary }): ReactNode {
  if (player.clubs.length === 0) return <p className="text-sm text-fg-muted">{words.none}</p>;
  return (
    <ul aria-label={words.label(player.name)} className="flex flex-col gap-2">
      {player.clubs.map((club) => (
        <li key={club.id} className="flex min-h-11 items-center justify-between gap-3">
          <span className="min-w-0 text-sm break-words text-fg-muted">{standing(club)}</span>
          {club.approved ? <LeaveClub player={player} club={club} /> : <CancelRequest player={player} club={club} />}
        </li>
      ))}
    </ul>
  );
}
