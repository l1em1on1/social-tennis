import "server-only";
import { cookies } from "next/headers";
import createClient, { type Client } from "openapi-fetch";
import { fetchRetryingReads } from "./retry-reads";
import type { paths } from "./schema";
import { sessionCookie } from "@/lib/session";

export type Api = Client<paths>;

/**
 * The browser can't read the credential, and only this server-side seam
 * attaches it to a request (ADR-0001).
 */
export async function apiWithSession(): Promise<Api> {
  const session = (await cookies()).get(sessionCookie())?.value;
  return createClient<paths>({
    baseUrl: process.env.API_URL,
    fetch: fetchRetryingReads,
    headers: session ? { Authorization: `Bearer ${session}` } : undefined,
  });
}
