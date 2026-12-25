"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LinkPending } from "@/components/ui/link-pending";
import { cx } from "@/lib/cx";

export type NavKey = "home" | "leagues" | "socials" | "profiles" | "manage" | "admin";

const items: Record<NavKey, { href: string; label: string; icon: ReactNode }> = {
  home: { href: "/", label: "Home", icon: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /> },
  leagues: { href: "/leagues", label: "Leagues", icon: <path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10" /> },
  // Two people, one behind the other: a night out together. Profiles is one person on their own.
  socials: {
    href: "/socials",
    label: "Socials",
    icon: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M15.5 3.3a4 4 0 0 1 0 7.4M18 14.2a7 7 0 0 1 4 6.8" />,
  },
  profiles: {
    href: "/profiles",
    label: "Profiles",
    icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
  },
  manage: { href: "/manage", label: "Manage", icon: <path d="M4 6h16M4 12h16M4 18h10M18 16l2 2 3-4" /> },
  admin: {
    href: "/admin",
    label: "Admin",
    icon: <path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z" />,
  },
};

/** Whether the page being looked at is this tab's, or under it. Home is only itself, since every address starts with its. */
function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The main navigation. On a phone, a bar of tabs fixed to the bottom of the screen; from the `md` breakpoint, a top
 * bar in the header, where the shell renders it either way. The server decides which entries a User sees (Manage and
 * Admin by role); this client component only marks the active one.
 */
export function BottomNav({ keys }: { keys: NavKey[] }): ReactNode {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className={cx(
        "fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]",
        // From md it is in the header, on the court.
        "md:static md:z-auto md:flex-1 md:border-t-0 md:bg-transparent md:pb-0 md:on-court",
      )}
    >
      <ul className="mx-auto flex max-w-md md:max-w-none md:justify-center md:gap-1">
        {keys.map((key) => {
          const { href, label, icon } = items[key];
          const active = isActive(pathname, href);
          return (
            <li key={key} className="flex-1 md:flex-none">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium",
                  "md:min-h-11 md:flex-row md:gap-2 md:rounded-md md:px-4 md:text-sm",
                  // The current tab: a bar above it on a phone, a darker patch of court from md.
                  active
                    ? "text-accent max-md:shadow-[inset_0_3px_0_var(--st-accent)] md:bg-accent-muted"
                    : "text-fg-muted hover:text-fg md:hover:bg-surface-muted",
                )}
              >
                {/* The icon turns into a spinner from the tap until the page arrives. */}
                <LinkPending className="size-6 md:size-5">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-6 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round] md:size-5"
                  >
                    {icon}
                  </svg>
                </LinkPending>
                {/* Between md and lg the header is tight: icons only, the label still read out. */}
                <span className="md:max-lg:sr-only">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
