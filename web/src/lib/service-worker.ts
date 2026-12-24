/**
 * Registers the app's service worker (public/sw.js), or checks for a newer one. Only where the browser has them, which
 * is https or localhost, so call it after asking.
 */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}
