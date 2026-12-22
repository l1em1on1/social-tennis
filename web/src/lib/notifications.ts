import "server-only";
import { apiWithSession } from "@/lib/api/server";

/**
 * How many of the signed-in User's notifications they haven't read, for the bell on every page. Undefined when the API
 * doesn't say: the page is still worth showing without a count.
 */
export async function unreadNotifications(): Promise<number | undefined> {
  const api = await apiWithSession();
  const { data } = await api.GET("/notifications/unread-count");
  return data?.unread;
}
