"use server";

import type { NotificationGroup } from "@/lib/notification-groups";
import type { PushDevice } from "@/lib/push";
import { writeCall } from "@/lib/writes";

/**
 * The signed-in User has seen their notifications, up to the newest they were shown (`through`, its `sentAt`): one that
 * came since stays unread. The whole app refreshes, since the bell is on every page.
 */
export async function markNotificationsRead(through: string) {
  return await writeCall((api) => api.PUT("/notifications/read", { body: { through } }));
}

/** The signed-in User turns their notifications on or off, all of them. Profiles comes back with the switch as saved. */
export async function setNotifications(on: boolean) {
  return await writeCall((api) => api.PUT("/notifications/preference", { body: { on } }), { refresh: "/profiles" });
}

/** And one group of them. */
export async function setNotificationGroup(group: NotificationGroup, on: boolean) {
  return await writeCall((api) => api.PUT("/notifications/preference/groups/{group}", { params: { path: { group } }, body: { on } }), {
    refresh: "/profiles",
  });
}

/** Notifications come to the phone or browser this session is on, at the address its browser gave. */
export async function turnOnDevice({ endpoint, p256dh, auth }: PushDevice) {
  return await writeCall((api) => api.PUT("/notifications/device", { body: { endpoint, p256dh, auth } }), { refresh: "/profiles" });
}

/** And stop coming to it. */
export async function turnOffDevice() {
  return await writeCall((api) => api.DELETE("/notifications/device"), { refresh: "/profiles" });
}
