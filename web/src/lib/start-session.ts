import "server-only";
import { cookies } from "next/headers";
import type { components } from "@/lib/api/schema";
import { cookieOptions, sessionCookie, signInRequestsCookie } from "@/lib/session";

export async function startSession(session: components["schemas"]["RedeemMagicLinkResponse"]): Promise<void> {
  const jar = await cookies();
  jar.set(sessionCookie(), session.token, { ...cookieOptions(), expires: new Date(session.expiresAt) });
  jar.delete({ name: signInRequestsCookie(), ...cookieOptions() });
}
