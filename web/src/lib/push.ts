import type { components } from "@/lib/api/schema";
import { registerServiceWorker } from "@/lib/service-worker";

/**
 * The browser's half of notifications on this device: its permission, its subscription to its maker's push service,
 * and the service worker that shows them (public/sw.js). The API keeps the subscription with the session
 * (`src/lib/actions/notifications.ts`). Only client components call this.
 */

/** A subscription as the API takes it. */
export type PushDevice = components["schemas"]["SetPushDeviceRequest"];

/** Whose subscription this browser holds, by User id: the browser itself doesn't say. */
const OWNER = "push-owner";

/**
 * Whether this browser can show notifications: `ready` to ask or already allowed, `blocked` by the member,
 * `home-screen` on an iPhone or iPad, which allows it only in an app on the Home Screen, or `none`.
 */
export type PushSupport = "ready" | "blocked" | "home-screen" | "none";

/** Whether this browser can show notifications, and what's in the way if it can't. Browser only. */
export function pushSupport(): PushSupport {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return Notification.permission === "denied" ? "blocked" : "ready";
  }
  // An iPad says it's a Mac, but no Mac has a touch screen.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return apple && !matchMedia("(display-mode: standalone)").matches ? "home-screen" : "none";
}

/** This browser's subscription to notifications; null while it has none. */
async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** A subscription as the API keeps it: where to send, and the keys to encrypt with. */
function deviceOf(subscription: PushSubscription): PushDevice {
  const { endpoint, keys } = subscription.toJSON();
  return { endpoint: endpoint ?? "", p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" };
}

/**
 * Asks the member, then subscribes: null if they didn't allow it. Call it straight from a tap, before anything is
 * awaited: a browser asks only then (MDN, "Notifications API").
 */
export async function subscribe(publicKey: string): Promise<PushDevice | null> {
  if ((await Notification.requestPermission()) !== "granted") return null;
  await registerServiceWorker();
  const { pushManager } = await navigator.serviceWorker.ready;
  // One made with another key would be refused rather than replaced.
  await (await pushManager.getSubscription())?.unsubscribe();
  return deviceOf(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
}

/** Bytes in base64url, as the API writes the key. */
const base64Url = (bytes: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** They don't want notifications in this browser: they turned down Home's offer, or turned them off. */
const TURNED_DOWN = "push-turned-down";

/** Remembers that no, until `claim`. */
export function turnDown(): void {
  localStorage.setItem(TURNED_DOWN, "1");
}

/**
 * Whether Home may offer to turn notifications on: not once turned down here, nor while this browser's subscription is
 * this User's, which PushDeviceKeeper gives the API again as they sign in.
 */
export function offersPush(userId: string): boolean {
  return localStorage.getItem(TURNED_DOWN) === null && localStorage.getItem(OWNER) !== userId;
}

/** This browser's subscription is this User's, from now until it's forgotten. */
export function claim(userId: string): void {
  localStorage.setItem(OWNER, userId);
  localStorage.removeItem(TURNED_DOWN);
}

/** Ends the browser's subscription, whoever's it was. Nothing it has already been sent is taken back. */
export async function unsubscribe(): Promise<void> {
  localStorage.removeItem(OWNER);
  if (!("serviceWorker" in navigator)) return;
  await (await currentSubscription())?.unsubscribe();
}

/**
 * The subscription this User turned on in this browser earlier, to give the API again: their session may be a new one.
 * One that someone else left here is ended instead, so their notifications don't come to this User. So is one made for
 * another key than `publicKey`, where that's known: its push service refuses whatever we send now.
 */
export async function ownDevice(userId: string, publicKey?: string): Promise<PushDevice | null> {
  if (pushSupport() !== "ready") return null;
  const subscription = Notification.permission === "granted" ? await currentSubscription() : null;
  if (!subscription) {
    // The browser dropped it, so it's nobody's, and Home may offer again.
    localStorage.removeItem(OWNER);
    return null;
  }
  const key = subscription.options.applicationServerKey;
  const outdated = publicKey !== undefined && key !== null && base64Url(key) !== publicKey;
  if (localStorage.getItem(OWNER) === userId && !outdated) return deviceOf(subscription);
  await unsubscribe();
  return null;
}
