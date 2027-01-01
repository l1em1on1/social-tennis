"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/text-link";
import { markNotificationsRead } from "@/lib/actions/notifications";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { CLUBS_TIME_ZONE, formatInstant } from "@/lib/dates";
import { notificationWords } from "@/words/notifications";

type Notification = components["schemas"]["NotificationSummary"];

/**
 * The User's notifications, newest first. Showing them marks them read, from an effect: Next.js may render a page it
 * only prefetches (Next.js docs, "Prefetching"). That refreshes the page and the bell, so any seen unread here,
 * when the list opened or in a later refresh, are remembered, and stay marked "New" until it's left.
 */
export function NotificationList({ notifications }: { notifications: Notification[] }): ReactNode {
  const [seenNew, setSeenNew] = useState<ReadonlySet<string>>(new Set());
  const unseen = notifications.filter((one) => !one.read && !seenNew.has(one.id));
  // Set while rendering, from what the refresh brought (react.dev, `useState`, "Storing information from previous renders").
  if (unseen.length > 0) setSeenNew(new Set([...seenNew, ...unseen.map((one) => one.id)]));
  const newestUnread = notifications.find((one) => !one.read)?.sentAt;

  useEffect(() => {
    if (newestUnread === undefined) return;
    // Nothing to say if it fails: they stay unread, and the next visit marks them.
    markNotificationsRead(newestUnread).catch(() => {});
  }, [newestUnread]);

  return (
    <ul className="-my-3 divide-y divide-border">
      {notifications.map(({ id, title, lines, link, sentAt, past }) => (
        <li key={id} className={cx("flex flex-col gap-1 py-3", past && "text-fg-muted")}>
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 font-semibold break-words">{title}</p>
            {past ? <Badge>{notificationWords.past}</Badge> : seenNew.has(id) && <Badge tone="accent">{notificationWords.new}</Badge>}
          </div>
          {lines.map((line, index) => (
            <p key={index} className="text-sm break-words">
              {line}
            </p>
          ))}
          <p className="text-sm text-fg-muted">{formatInstant(sentAt, CLUBS_TIME_ZONE)}</p>
          {link && (
            <TextLink href={link.path}>
              {link.text}
              <span className="sr-only">: {title}</span>
            </TextLink>
          )}
        </li>
      ))}
    </ul>
  );
}
