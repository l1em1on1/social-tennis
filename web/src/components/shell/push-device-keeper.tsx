"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { turnOnDevice } from "@/lib/actions/notifications";
import { ownDevice } from "@/lib/push";

/**
 * Gives the API this browser's push subscription again, each time a signed-in member opens the app, if they turned
 * notifications on here: after signing in again, that ties the device to the new session, so signing out and the
 * switch still find it (`PushDevice` in the API). It also passes on an address the browser has changed. And it reads
 * the page again when a notification comes or is tapped (public/sw.js), and when the app is brought back to the front:
 * moving between pages keeps the layout, and the bell's count with it.
 */
export function PushDeviceKeeper({ userId }: { userId: string }): ReactNode {
  const router = useRouter();

  useEffect(() => {
    // Not there on plain http.
    const worker = "serviceWorker" in navigator ? navigator.serviceWorker : null;
    const onMessage = ({ data }: MessageEvent): void => {
      if (data === "refresh") router.refresh();
    };
    const onVisible = (): void => {
      if (document.visibilityState === "visible") router.refresh();
    };
    worker?.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      worker?.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  useEffect(() => {
    ownDevice(userId)
      .then((device) => device && turnOnDevice(device))
      // The next time the app opens tries again, and nothing on this page depends on it.
      .catch(() => undefined);
  }, [userId]);
  return null;
}
