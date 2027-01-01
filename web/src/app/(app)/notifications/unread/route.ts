import { unreadNotifications } from "@/lib/notifications";

// The signed-in User's, and it changes by itself: never cached.
export const dynamic = "force-dynamic";

/** For the bell of a page already open (`components/shell/live-notification-bell.tsx`). */
export async function GET(): Promise<Response> {
  const unread = await unreadNotifications();
  const headers = { "Cache-Control": "private, no-store" };
  return unread === undefined ? new Response(null, { status: 502, headers }) : Response.json({ unread }, { headers });
}
