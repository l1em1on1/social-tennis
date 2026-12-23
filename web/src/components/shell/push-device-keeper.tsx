"use client";

import { useEffect } from "react";
import { turnOnDevice } from "@/lib/actions/notifications";
import { ownDevice } from "@/lib/push";

/**
 * Gives the API this browser's push subscription again, each time a signed-in member opens the app, if they turned
 * notifications on here: after signing in again, that ties the device to the new session, so signing out and the
 * switch still find it (`PushDevice` in the API). It also passes on an address the browser has changed.
 */
export function PushDeviceKeeper({ userId }: { userId: string }) {
  useEffect(() => {
    ownDevice(userId)
      .then((device) => device && turnOnDevice(device))
      // The next time the app opens tries again, and nothing on this page depends on it.
      .catch(() => undefined);
  }, [userId]);
  return null;
}
