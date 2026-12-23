import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogOutForm } from "@/components/log-out-form";
import { NotificationGroupSwitches, NotificationSwitch } from "@/components/notification-switch";
import { PlayerForm } from "@/components/player-form";
import { PushDeviceSwitch } from "@/components/push-device-switch";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { leaveClub, switchActingPlayer } from "@/lib/actions/players";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";
import { playerNotices } from "./notices";
import { PageTitle } from "@/components/shell/page-title";

type Schemas = components["schemas"];

export const metadata: Metadata = { title: "Profiles" };

/** The signed-in User's notification switches; undefined if the API didn't answer, which the page reports. */
async function notificationPreference(): Promise<Schemas["GetNotificationPreferenceResponse"] | undefined> {
  const api = await apiWithSession();
  const { data } = await api.GET("/notifications/preference");
  return data;
}

/** Whether notifications come to this phone or browser, and the key to turn them on with; undefined if the API didn't answer. */
async function pushDevice(): Promise<Schemas["GetPushDeviceResponse"] | undefined> {
  const api = await apiWithSession();
  const { data } = await api.GET("/notifications/device");
  return data;
}

/** The Players on this login: add one, edit one, choose who to play as, leave a Club. Notifications, and sign-out. */
export default async function ProfilesPage({ searchParams }: PageProps<"/profiles">): Promise<ReactNode> {
  // The switch's read never throws, so a session the API no longer honours still reaches getViewer's redirect to /login.
  const [viewer, query, notifications, device] = await Promise.all([getViewer(), searchParams, notificationPreference(), pushDevice()]);
  if (!notifications) {
    throw new Error("GET /notifications/preference failed");
  }
  if (!device) {
    throw new Error("GET /notifications/device failed");
  }
  const notice = playerNotices.read(query);

  return (
    <PageColumn>
      <PageTitle>Profiles</PageTitle>

      {notice && <ErrorState {...notice.words} />}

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
                <li key={`${player.id}:${player.name}:${player.gender}`} className="flex flex-col gap-2 py-3">
                  <div className="flex min-h-11 items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium break-words">{player.name}</p>
                      <p className="text-sm text-fg-muted">{player.gender ?? "No gender yet"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {acting && <Badge tone="accent">Playing as</Badge>}
                      <Sheet title={`Edit ${player.name}`} triggerIcon="pencil" triggerWord="Edit" trigger={`Edit ${player.name}`}>
                        <PlayerForm id={`player-${player.id}`} label="Name" submitLabel="Save" from="/profiles" details player={player} />
                      </Sheet>
                    </div>
                  </div>
                  <div className="flex flex-col text-sm">
                    <Link
                      href={`/profiles/${player.id}/default-times`}
                      className="inline-flex min-h-11 items-center self-start font-medium text-accent underline"
                    >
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
                          {/* Each club gives its own level, so it's said beside the club. */}
                          <span className="min-w-0 text-sm break-words text-fg-muted">
                            {[
                              club.approved ? `Member of ${club.name}` : `Waiting to join ${club.name}`,
                              club.level === null ? null : `Level ${club.level}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {club.approved ? (
                            // Behind a sheet: coming back means asking a Manager again.
                            <Sheet title={`Leave ${club.name}?`} triggerIcon="leave" triggerWord="Leave" trigger={`Leave ${club.name}`}>
                              <p className="text-fg-muted">
                                {player.name} won&apos;t be a member of {club.name} any more. Coming back may mean asking a manager again.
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

      {/* The login's, not a Player's: its switches are for every Player it holds. With the main one off, nothing comes to a device either. */}
      <Card title="Notifications">
        <div className="flex flex-col gap-4">
          <NotificationSwitch on={notifications.on} />
          {notifications.on && <NotificationGroupSwitches on={{ Games: notifications.games, Socials: notifications.socials }} />}
          {notifications.on && device.publicKey && (
            <PushDeviceSwitch on={device.on} publicKey={device.publicKey} userId={viewer.userId} games={notifications.games} />
          )}
        </div>
      </Card>

      <Card title="Account">
        <p className="mb-3 text-sm text-fg-muted">Signed in as {viewer.email}</p>
        <LogOutForm />
      </Card>
    </PageColumn>
  );
}
