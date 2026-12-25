"use server";

import type { NotificationGroup } from "@/lib/notification-groups";
import type { PushDevice } from "@/lib/push";
import { writeCall, type Written } from "@/lib/writes";

/**
 * The signed-in User has seen their notifications, up to the newest they were shown (`through`, its `sentAt`): one that
 * came since stays unread. The whole app refreshes, since the bell is on every page.
 */
export async function markNotificationsRead(through: string): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/read", { body: { through } }));
}

/** The signed-in User turns their notifications on or off, all of them. Profiles comes back with the switch as saved. */
export async function setNotifications(on: boolean): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/preference", { body: { on } }), { refresh: "/profiles" });
}

/** The signed-in User turns one group of their notifications on or off. */
export async function setNotificationGroup(group: NotificationGroup, on: boolean): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/preference/groups/{group}", { params: { path: { group } }, body: { on } }), {
    refresh: "/profiles",
  });
}

/** The signed-in User turns one Social's own notifications on or off. Its page comes back with the switch as saved. */
export async function setSocialNotifications(socialId: string, on: boolean): Promise<Written> {
  return await writeCall((api) => api.PUT("/socials/{socialId}/notifications", { params: { path: { socialId } }, body: { on } }), {
    refresh: `/socials/${socialId}`,
  });
}

/**
 * Notifications come to the phone or browser this session is on, at the address its browser gave. The whole app
 * refreshes, since Home and Profiles both show whether this device is on.
 */
export async function turnOnDevice({ endpoint, p256dh, auth }: PushDevice): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/device", { body: { endpoint, p256dh, auth } }));
}

/** And stop coming to it, refreshing the same. */
export async function turnOffDevice(): Promise<Written> {
  return await writeCall((api) => api.DELETE("/notifications/device"));
}
