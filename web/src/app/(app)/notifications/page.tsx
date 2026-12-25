import type { ReactNode } from "react";
import type { Metadata } from "next";
import { NotificationList } from "@/components/notification-list";
import { PageTitle } from "@/components/shell/page-title";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Notifications" };

/**
 * What happened that concerns the signed-in User (CONTEXT.md, "Notification"), for all their Players at once. The bell
 * in the header leads here, and opening it marks them read.
 */
export default async function NotificationsPage(): Promise<ReactNode> {
  // `getViewer` sends a session that has gone to sign in.
  const [, api] = await Promise.all([getViewer(), apiWithSession()]);
  const { data, response } = await api.GET("/notifications");
  if (!data) {
    throw new Error(`GET /notifications failed with ${response.status}`);
  }

  return (
    <>
      <PageTitle>Notifications</PageTitle>
      {data.notifications.length === 0 ? (
        <EmptyState
          title="Nothing new"
          description="News of your games, socials, clubs and leagues shows up here. Pick which ones you get in Profiles."
        />
      ) : (
        <Card>
          <NotificationList notifications={data.notifications} />
        </Card>
      )}
    </>
  );
}
