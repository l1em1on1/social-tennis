import type { ReactNode } from "react";
import type { Metadata } from "next";
import { NotificationList } from "@/components/notification-list";
import { PageTitle } from "@/components/shell/page-title";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";
import { notificationWords } from "@/words/notifications";

export const metadata: Metadata = { title: notificationWords.title };

/**
 * For all their Players at once. The bell in the header leads here, and opening
 * it marks them read.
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
      <PageTitle>{notificationWords.title}</PageTitle>
      {data.notifications.length === 0 ? (
        <EmptyState {...notificationWords.none} />
      ) : (
        <Card>
          <NotificationList notifications={data.notifications} />
        </Card>
      )}
    </>
  );
}
