import type { Metadata } from "next";
import Link from "next/link";
import { PlayerForm } from "@/components/player-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { leaveClub, logout, switchActingPlayer } from "@/lib/actions";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";

export const metadata: Metadata = { title: "Profiles" };

/** The Players on this login: add one, edit one, choose who to play as, leave a Club. And sign-out. */
export default async function ProfilesPage({ searchParams }: PageProps<"/profiles">) {
  const [viewer, { error }] = await Promise.all([getViewer(), searchParams]);

  return (
    <PageColumn>
      <h1 className="text-4xl leading-none font-black">Profiles</h1>

      {error === "name" && (
        <ErrorState title="Hmm, that didn't save" description="A name can't be blank, over 100 characters, or have a tab in it. Pick a level and gender from the lists." />
      )}
      {error === "limit" && (
        <ErrorState title="Hmm, that's as many players as you can add yourself" description="Ask your club's manager to add anyone else." />
      )}

      <Card title="Your players">
        {viewer.players.length === 0 ? (
          <EmptyState
            title="No players yet"
            description="Add yourself to join clubs and leagues. If you only run leagues, you don't need one."
          />
        ) : (
          <ul className="-my-2 divide-y divide-border">
            {viewer.players.map((player) => {
              const acting = player.id === viewer.actingPlayer?.id;
              return (
                // Keyed by what the sheet edits: saving remounts the row, so its sheet starts closed with the new values.
                <li
                  key={`${player.id}:${player.name}:${player.gender}:${player.level}`}
                  className="flex flex-col gap-2 py-3"
                >
                  <div className="flex min-h-11 items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium break-words">{player.name}</p>
                      <p className="text-sm text-fg-muted">
                        {[player.gender, player.level === null ? null : `Level ${player.level}`]
                          .filter(Boolean)
                          .join(" · ") || "No level or gender yet"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {acting && <Badge tone="accent">Playing as</Badge>}
                      <Sheet
                        title={`Edit ${player.name}`}
                        triggerIcon="pencil"
                        triggerWord="Edit"
                        trigger={`Edit ${player.name}`}
                      >
                        <PlayerForm
                          id={`player-${player.id}`}
                          label="Name"
                          submitLabel="Save"
                          from="/profiles"
                          details
                          player={player}
                        />
                      </Sheet>
                    </div>
                  </div>
                  <div className="flex flex-col text-sm">
                    <Link href={`/profiles/${player.id}/default-times`} className="inline-flex min-h-11 items-center self-start font-medium text-accent underline">
                      Your usual week
                    </Link>
                    <p className="text-fg-muted">The times you can normally play each day</p>
                  </div>
                  {player.clubs.length === 0 ? (
                    <p className="text-sm text-fg-muted">Not in a club yet</p>
                  ) : (
                    <ul aria-label={`${player.name}'s clubs`} className="flex flex-col gap-2">
                      {player.clubs.map((club) => (
                        <li key={club.id} className="flex min-h-11 items-center justify-between gap-3">
                          <span className="min-w-0 text-sm break-words text-fg-muted">
                            {club.approved ? `Member of ${club.name}` : `Waiting to join ${club.name}`}
                          </span>
                          {club.approved ? (
                            // Behind a sheet: coming back means asking a Manager again.
                            <Sheet
                              title={`Leave ${club.name}?`}
                              triggerIcon="leave"
                              triggerWord="Leave"
                              trigger={`Leave ${club.name}`}
                            >
                              <p className="text-fg-muted">
                                {player.name} won&apos;t be a member of {club.name} any more. Coming back may mean asking a
                                manager again.
                              </p>
                              <form action={leaveClub}>
                                <input type="hidden" name="clubId" value={club.id} />
                                <input type="hidden" name="playerId" value={player.id} />
                                <SubmitButton variant="danger" fullWidth pendingLabel="Leaving…">
                                  Leave club
                                </SubmitButton>
                              </form>
                            </Sheet>
                          ) : (
                            <form action={leaveClub}>
                              <input type="hidden" name="clubId" value={club.id} />
                              <input type="hidden" name="playerId" value={player.id} />
                              <SubmitButton
                                variant="secondary"
                                pendingLabel="Cancelling…"
                                aria-label={`Cancel request to join ${club.name}`}
                              >
                                Cancel request
                              </SubmitButton>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {!acting && (
                    <form action={switchActingPlayer}>
                      <input type="hidden" name="playerId" value={player.id} />
                      <SubmitButton variant="secondary">Play as {player.name.split(" ")[0]}</SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Keyed by the count: adding a Player remounts the sheet, so it starts empty next time. */}
        <div className="mt-4" key={viewer.players.length}>
          <Sheet title="Add a player" trigger={viewer.players.length === 0 ? "Add yourself" : "Add another player"}>
            <PlayerForm
              id="new-player"
              label="Name"
              hint={
                viewer.players.length === 0
                  ? "It's the name other players see on ladders and scores."
                  : "For someone you look after, such as a child. They play from your login."
              }
              submitLabel="Add player"
              from="/profiles"
              details
            />
          </Sheet>
        </div>
      </Card>

      <Card title="Account">
        <p className="mb-3 text-sm text-fg-muted">Signed in as {viewer.email}</p>
        <form action={logout}>
          <SubmitButton variant="secondary" fullWidth pendingLabel="Logging out…">
            Log out
          </SubmitButton>
        </form>
      </Card>
    </PageColumn>
  );
}
