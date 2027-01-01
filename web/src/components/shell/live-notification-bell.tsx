"use client";

import { useEffect, useState, type ReactNode } from "react";
import { NotificationBell } from "./notification-bell";

type Count = { unread: number | undefined };

/**
 * The bell, counting again when a notification comes (public/sw.js) and when the app is brought back to the front.
 * It asks for the count alone: refreshing the page would give an open form a newer version than the one its member is
 * looking at, and a refresh that fails loads the page afresh, without what they've typed.
 */
export function LiveNotificationBell({ asRendered }: { asRendered: Count }): ReactNode {
  const [latest, setLatest] = useState<Count & { since: Count }>();

  useEffect(() => {
    let reading = new AbortController();
    const readAgain = (): void => {
      reading.abort();
      reading = new AbortController();
      fetch("/notifications/unread", { signal: reading.signal })
        .then((response) => response.json() as Promise<Count>)
        .then(({ unread }) => setLatest({ unread, since: asRendered }))
        // Signed out, no signal or the app asleep: the count shown stays.
        .catch(() => undefined);
    };
    const onMessage = ({ data }: MessageEvent): void => {
      if (data === "news") readAgain();
    };
    const onVisible = (): void => {
      if (document.visibilityState === "visible") readAgain();
    };
    // Not there on plain http.
    const worker = "serviceWorker" in navigator ? navigator.serviceWorker : null;
    worker?.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      reading.abort();
      worker?.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [asRendered]);

  // Each render of the layout by the server is a new object, and newer than what was read before it.
  return <NotificationBell unread={latest?.since === asRendered ? latest.unread : asRendered.unread} />;
}
