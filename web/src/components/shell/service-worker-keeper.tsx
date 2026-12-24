"use client";

import { useEffect } from "react";
import { registerServiceWorker } from "@/lib/service-worker";

/**
 * Gives this browser the app's service worker, signed in or not, so that next time a page that opens while the app is
 * waking waits for it, rather than ending in the browser's own error (public/sw.js).
 */
export function ServiceWorkerKeeper(): null {
  useEffect(() => {
    // Not there on plain http.
    if (!("serviceWorker" in navigator)) return;
    // Some private windows refuse one: the app works without.
    registerServiceWorker().catch(() => undefined);
  }, []);
  return null;
}
