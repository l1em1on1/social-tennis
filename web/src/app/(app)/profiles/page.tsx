import type { ReactNode } from "react";
import type { Metadata } from "next";
import { LogOutForm } from "@/components/log-out-form";
import { NotificationGroupSwitches, NotificationSwitch, OwnChangesSwitch } from "@/components/notification-switch";
import { ProfilePlayers } from "@/components/profile-players";
import { PushDeviceSwitch } from "@/components/push-device-switch";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { notificationWords } from "@/words/notifications";
import { playerNotices, profileWords } from "@/words/profiles";

type Schemas = components["schemas"];

const { account } = profileWords;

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

/** The login's, not a Player's: its switches are for every Player it holds. With the main one off, nothing comes to a device either. */
function NotificationsCard({
  userId,
  preference,
  device,
}: {
  userId: string;
  preference: Schemas["GetNotificationPreferenceResponse"];
  device: Schemas["GetPushDeviceResponse"];
}): ReactNode {
  return (
    <Card title={notificationWords.title}>
      <div className="flex flex-col gap-4">
        <NotificationSwitch on={preference.on} />
        {preference.on && (
          <NotificationGroupSwitches
            on={{
              Games: preference.games,
              Socials: preference.socials,
              Leagues: preference.leagues,
              Managing: preference.managing,
            }}
          />
        )}
        {preference.on && preference.ownChanges !== null && <OwnChangesSwitch on={preference.ownChanges} />}
        {preference.on && device.publicKey && (
          <PushDeviceSwitch on={device.on} publicKey={device.publicKey} userId={userId} groups={preference} />
        )}
      </div>
    </Card>
  );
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

      <ProfilePlayers players={viewer.players} actingId={viewer.actingPlayer?.id ?? null} />
      <NotificationsCard userId={viewer.userId} preference={notifications} device={device} />
      <Card title={account.title}>
        <p className="mb-3 text-sm text-fg-muted">{account.signedInAs(viewer.email)}</p>
        <LogOutForm />
      </Card>
    </PageColumn>
  );
}
