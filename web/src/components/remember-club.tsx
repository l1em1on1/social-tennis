"use client";

import { useEffect, type ReactNode } from "react";
import { LAST_CLUB_COOKIE } from "@/lib/session";

/** What the privacy notice says (ADR-0024). */
const THIRTY_DAYS = 30 * 24 * 60 * 60;

/**
 * Keeps which Club was opened, so Manage opens there next time. The browser sets the cookie, since a page can't
 * (Next.js docs, `cookies`), and only once the Club is on screen, where a prefetch never gets.
 */
export function RememberClub({ clubId }: { clubId: string }): ReactNode {
  useEffect(() => {
    const { name, path } = LAST_CLUB_COOKIE;
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${clubId}; Path=${path}; Max-Age=${THIRTY_DAYS}; SameSite=Lax${secure}`;
  }, [clubId]);
  return null;
}
