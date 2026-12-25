"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { iconButtonClasses } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import { LinkPending } from "@/components/ui/link-pending";
import { cx } from "@/lib/cx";

/** The most the bell counts to: its badge has room for no more. */
const MOST_SHOWN = 9;

/** The way to the notifications page, in the shell's header, with how many are unread, if any. */
export function NotificationBell({ unread = 0 }: { unread?: number }): ReactNode {
  // The same in the badge and the bell's name, so it can be said as seen (WCAG 2.5.3).
  const count = unread > MOST_SHOWN ? `${MOST_SHOWN}+` : `${unread}`;
  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? `Notifications, ${count} unread` : "Notifications"}
      title="Notifications"
      className={cx(iconButtonClasses(), "relative on-court")}
    >
      <LinkPending className="size-6">
        <Icon name="bell" className="size-6" />
      </LinkPending>
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ball px-1 text-xs font-bold text-ball-fg"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
