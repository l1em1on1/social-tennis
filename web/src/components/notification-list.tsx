"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { markNotificationsRead } from "@/lib/actions/notifications";
import type { components } from "@/lib/api/schema";
import { CLUBS_TIME_ZONE, formatInstant } from "@/lib/dates";

type Notification = components["schemas"]["NotificationSummary"];

/**
 * The User's notifications, newest first. Showing them marks them read, from an effect: Next.js may render a page it
 * only prefetches (Next.js docs, "Prefetching"). That refreshes the page and the bell, so the ones that were unread
 * when the list opened are kept here, and stay marked "New" until it's left.
 */
export function NotificationList({ notifications }: { notifications: Notification[] }) {
  const [newOnOpening] = useState(() => new Set(notifications.filter((one) => !one.read).map((one) => one.id)));
  const newestUnread = notifications.find((one) => !one.read)?.sentAt;

  useEffect(() => {
    if (newestUnread === undefined) return;
    // Nothing to say if it fails: they stay unread, and the next visit marks them.
    markNotificationsRead(newestUnread).catch(() => {});
  }, [newestUnread]);

  return (
    <ul className="-my-3 divide-y divide-border">
      {notifications.map(({ id, title, lines, link, sentAt, read }) => (
        <li key={id} className="flex flex-col gap-1 py-3">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 font-semibold break-words">{title}</p>
            {(!read || newOnOpening.has(id)) && <Badge tone="accent">New</Badge>}
          </div>
          {lines.map((line, index) => (
            <p key={index} className="text-sm break-words">
              {line}
            </p>
          ))}
          <p className="text-sm text-fg-muted">{formatInstant(sentAt, CLUBS_TIME_ZONE)}</p>
          {link && (
            <Link href={link.path} className="inline-flex min-h-11 items-center self-start font-medium text-accent underline">
              {link.text}
              <span className="sr-only">: {title}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
