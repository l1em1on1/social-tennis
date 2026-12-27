import type { ReactNode } from "react";
import { PlayerForm } from "@/components/player-form";
import { ProfileClubs } from "@/components/profile-clubs";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextLink } from "@/components/ui/text-link";
import { switchActingPlayer } from "@/lib/actions/players";
import type { PlayerSummary } from "@/lib/viewer";
import { profileWords, usualWeekWords } from "@/words/profiles";

const { players: words } = profileWords;

function EditPlayer({ player }: { player: PlayerSummary }): ReactNode {
  return (
    <Sheet title={words.edit.title(player.name)} triggerIcon="pencil" triggerWord={words.edit.word} trigger={words.edit.title(player.name)}>
      <PlayerForm
        id={`player-${player.id}`}
        label={words.edit.nameLabel}
        submitLabel={words.edit.submit}
        from="/profiles"
        player={player}
      />
    </Sheet>
  );
}

function PlayerRow({ player, acting }: { player: PlayerSummary; acting: boolean }): ReactNode {
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium break-words">{player.name}</p>
          <p className="text-sm text-fg-muted">{player.gender ? words.gender[player.gender] : words.noGender}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {acting && <Badge tone="accent">{words.acting}</Badge>}
          <EditPlayer player={player} />
        </div>
      </div>
      <div className="flex flex-col text-sm">
        <TextLink href={`/profiles/${player.id}/default-times`}>{usualWeekWords.title}</TextLink>
        <p className="text-fg-muted">{usualWeekWords.linkHint}</p>
      </div>
      <ProfileClubs player={player} />
      {!acting && (
        <form action={switchActingPlayer}>
          <HiddenFields fields={{ playerId: player.id }} />
          <SubmitButton variant="secondary">{words.playAs(player.name.split(" ")[0])}</SubmitButton>
        </form>
      )}
    </li>
  );
}

function AddPlayer({ first }: { first: boolean }): ReactNode {
  return (
    <Sheet title={words.add.title} trigger={first ? words.add.yourself : words.add.another}>
      <PlayerForm
        id="new-player"
        label={words.add.nameLabel}
        hint={first ? words.add.yourselfHint : words.add.anotherHint}
        submitLabel={words.add.submit}
        from="/profiles"
      />
    </Sheet>
  );
}

export function ProfilePlayers({ players, actingId }: { players: PlayerSummary[]; actingId: string | null }): ReactNode {
  return (
    <Card title={words.title}>
      {players.length === 0 ? (
        <EmptyState {...words.none} />
      ) : (
        <ul className="-my-2 divide-y divide-border">
          {players.map((player) => (
            // Keyed by what the sheet edits: saving remounts the row, so its sheet starts closed with the new values.
            <PlayerRow key={`${player.id}:${player.name}:${player.gender}`} player={player} acting={player.id === actingId} />
          ))}
        </ul>
      )}
      {/* Keyed by the count: adding a Player remounts the sheet, so it starts empty next time. */}
      <div className="mt-4" key={players.length}>
        <AddPlayer first={players.length === 0} />
      </div>
    </Card>
  );
}
