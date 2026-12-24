import "server-only";
import createClient from "openapi-fetch";
import { fetchRetryingReads } from "./retry-reads";
import type { paths } from "./schema";

// Server-side only, and without a session: for the calls made before there is
// one, asking for a sign-in link and redeeming it. Every other call carries
// the session, through apiWithSession() (./server.ts). API_URL points at the
// api service inside the compose network; the browser never calls the .NET API
// directly (ADR-0001).
export const api = createClient<paths>({ baseUrl: process.env.API_URL, fetch: fetchRetryingReads });
