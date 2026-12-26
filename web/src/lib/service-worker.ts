/**
 * Only where the browser has service workers, which is https or localhost, so
 * call it after asking.
 */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}
