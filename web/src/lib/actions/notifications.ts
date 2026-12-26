"use server";

import type { NotificationGroup } from "@/lib/notification-groups";
import type { PushDevice } from "@/lib/push";
import { writeCall, type Written } from "@/lib/writes";

/**
 * Only up to `through`, the newest they were shown: one that came since stays
 * unread.
 */
export async function markNotificationsRead(through: string): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/read", { body: { through } }));
}

export async function setNotifications(on: boolean): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/preference", { body: { on } }), { refresh: "/profiles" });
}

export async function setNotificationGroup(group: NotificationGroup, on: boolean): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/preference/groups/{group}", { params: { path: { group } }, body: { on } }), {
    refresh: "/profiles",
  });
}

export async function setSocialNotifications(socialId: string, on: boolean): Promise<Written> {
  return await writeCall((api) => api.PUT("/socials/{socialId}/notifications", { params: { path: { socialId } }, body: { on } }), {
    refresh: `/socials/${socialId}`,
  });
}

export async function turnOnDevice({ endpoint, p256dh, auth }: PushDevice): Promise<Written> {
  return await writeCall((api) => api.PUT("/notifications/device", { body: { endpoint, p256dh, auth } }));
}

export async function turnOffDevice(): Promise<Written> {
  return await writeCall((api) => api.DELETE("/notifications/device"));
}
