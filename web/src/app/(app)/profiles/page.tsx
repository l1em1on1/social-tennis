import type { ReactNode } from "react";
import type { Metadata } from "next";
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
import { PageTitle } from "@/components/shell/page-title";
import { TextLink } from "@/components/ui/text-link";
import { notificationWords } from "@/words/notifications";
import { playerNotices, profileWords, usualWeekWords } from "@/words/profiles";

type Schemas = components["schemas"];

const { players, clubs, account } = profileWords;

export const metadata: Metadata = { title: profileWords.title };

/** Undefined if the API didn't answer, which the page reports. */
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
      <PageTitle>{profileWords.title}</PageTitle>

      {notice && <ErrorState {...notice.words} />}

      <Card title={players.title}>
        {viewer.players.length === 0 ? (
          <EmptyState {...players.none} />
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
                      <p className="text-sm text-fg-muted">{player.gender ? players.gender[player.gender] : players.noGender}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {acting && <Badge tone="accent">{players.acting}</Badge>}
                      <Sheet
                        title={players.edit.title(player.name)}
                        triggerIcon="pencil"
                        triggerWord={players.edit.word}
                        trigger={players.edit.title(player.name)}
                      >
                        <PlayerForm
                          id={`player-${player.id}`}
                          label={players.edit.nameLabel}
                          submitLabel={players.edit.submit}
                          from="/profiles"
                          player={player}
                        />
                      </Sheet>
                    </div>
                  </div>
                  <div className="flex flex-col text-sm">
                    <TextLink href={`/profiles/${player.id}/default-times`}>{usualWeekWords.title}</TextLink>
                    <p className="text-fg-muted">{usualWeekWords.linkHint}</p>
                  </div>
                  {player.clubs.length === 0 ? (
                    <p className="text-sm text-fg-muted">{clubs.none}</p>
                  ) : (
                    <ul aria-label={clubs.label(player.name)} className="flex flex-col gap-2">
                      {player.clubs.map((club) => (
                        <li key={club.id} className="flex min-h-11 items-center justify-between gap-3">
                          {/* Each club gives its own level, so it's said beside the club. */}
                          <span className="min-w-0 text-sm break-words text-fg-muted">
                            {[
                              club.approved ? clubs.memberOf(club.name) : clubs.waitingFor(club.name),
                              club.level === null ? null : clubs.level(club.level),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {club.approved ? (
                            // Behind a sheet: coming back means asking a Manager again.
                            <Sheet
                              title={clubs.leave.title(club.name)}
                              triggerIcon="leave"
                              triggerWord={clubs.leave.word}
                              trigger={clubs.leave.trigger(club.name)}
                            >
                              <p className="text-fg-muted">{clubs.leave.warning({ player: player.name, club: club.name })}</p>
                              <form action={leaveClub}>
                                <input type="hidden" name="clubId" value={club.id} />
                                <input type="hidden" name="playerId" value={player.id} />
                                <SubmitButton variant="danger" fullWidth pendingLabel={clubs.leave.pending}>
                                  {clubs.leave.submit}
                                </SubmitButton>
                              </form>
                            </Sheet>
                          ) : (
                            <form action={leaveClub}>
                              <input type="hidden" name="clubId" value={club.id} />
                              <input type="hidden" name="playerId" value={player.id} />
                              <SubmitButton
                                variant="secondary"
                                pendingLabel={clubs.cancel.pending}
                                aria-label={clubs.cancel.label(club.name)}
                              >
                                {clubs.cancel.submit}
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
                      <SubmitButton variant="secondary">{players.playAs(player.name.split(" ")[0])}</SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Keyed by the count: adding a Player remounts the sheet, so it starts empty next time. */}
        <div className="mt-4" key={viewer.players.length}>
          <Sheet title={players.add.title} trigger={viewer.players.length === 0 ? players.add.yourself : players.add.another}>
            <PlayerForm
              id="new-player"
              label={players.add.nameLabel}
              hint={viewer.players.length === 0 ? players.add.yourselfHint : players.add.anotherHint}
              submitLabel={players.add.submit}
              from="/profiles"
            />
          </Sheet>
        </div>
      </Card>

      {/* The login's, not a Player's: its switches are for every Player it holds. With the main one off, nothing comes to a device either. */}
      <Card title={notificationWords.title}>
        <div className="flex flex-col gap-4">
          <NotificationSwitch on={notifications.on} />
          {notifications.on && (
            <NotificationGroupSwitches
              on={{
                Games: notifications.games,
                Socials: notifications.socials,
                Leagues: notifications.leagues,
                Managing: notifications.managing,
              }}
            />
          )}
          {notifications.on && device.publicKey && (
            <PushDeviceSwitch on={device.on} publicKey={device.publicKey} userId={viewer.userId} groups={notifications} />
          )}
        </div>
      </Card>

      <Card title={account.title}>
        <p className="mb-3 text-sm text-fg-muted">{account.signedInAs(viewer.email)}</p>
        <LogOutForm />
      </Card>
    </PageColumn>
  );
}
