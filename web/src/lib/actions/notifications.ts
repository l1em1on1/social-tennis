"use server";

import { writeCall } from "@/lib/writes";

/**
 * The signed-in User has seen their notifications, up to the newest they were shown (`through`, its `sentAt`): one that
 * came since stays unread. The whole app refreshes, since the bell is on every page.
 */
export async function markNotificationsRead(through: string) {
  return await writeCall((api) => api.PUT("/notifications/read", { body: { through } }));
}
