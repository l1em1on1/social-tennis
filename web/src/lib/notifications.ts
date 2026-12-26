import "server-only";
import { apiWithSession } from "@/lib/api/server";

/**
 * Undefined when the API doesn't say: the page is still worth showing without a
 * count.
 */
export async function unreadNotifications(): Promise<number | undefined> {
  const api = await apiWithSession();
  const { data } = await api.GET("/notifications/unread-count");
  return data?.unread;
}
