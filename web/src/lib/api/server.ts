import "server-only";
import { cookies } from "next/headers";
import createClient, { type Client } from "openapi-fetch";
import { fetchRetryingReads } from "./retry-reads";
import type { paths } from "./schema";
import { sessionCookie } from "@/lib/session";

/** The API as the signed-in User calls it. */
export type Api = Client<paths>;

/**
 * API client carrying the current visitor's session (if any) as a Bearer
 * token. The opaque session credential lives in an HttpOnly cookie the
 * browser can't read; only this server-side seam ever attaches it to a
 * request (ADR-0001 — tokens stay server-side).
 */
export async function apiWithSession(): Promise<Api> {
  const session = (await cookies()).get(sessionCookie())?.value;
  return createClient<paths>({
    baseUrl: process.env.API_URL,
    fetch: fetchRetryingReads,
    headers: session ? { Authorization: `Bearer ${session}` } : undefined,
  });
}
