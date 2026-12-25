import "server-only";
import { cookies } from "next/headers";
import type { components } from "@/lib/api/schema";
import { cookieOptions, sessionCookie, signInRequestsCookie } from "@/lib/session";

/** Signs this browser in, by the emailed link or its code: keeps the session, and drops the requests it made for the email. */
export async function startSession(session: components["schemas"]["RedeemMagicLinkResponse"]): Promise<void> {
  const jar = await cookies();
  jar.set(sessionCookie(), session.token, { ...cookieOptions(), expires: new Date(session.expiresAt) });
  jar.delete({ name: signInRequestsCookie(), ...cookieOptions() });
}
