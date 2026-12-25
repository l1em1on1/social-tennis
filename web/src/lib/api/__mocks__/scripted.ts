/**
 * The API as a story scripts it (ADR-0042). Stories run the real server actions: Storybook swaps
 * `@/lib/api/server` for `./server.ts`, whose `apiWithSession()` hands them this client. A story scripts its replies
 * in `beforeEach` and asserts on what the actions sent:
 *
 *   beforeEach: () => scriptApi({ "PUT /clubs/{clubId}/join-link": { status: 204 } }),
 *
 * It's openapi-fetch's own client, answered by a middleware rather than the network (openapi-fetch docs, "Middleware":
 * a `Response` from `onRequest` skips the request), so an action reads the reply exactly as it would the API's. A call
 * nothing scripted never answers, so a pressed button stays pending: what you see pressing one in Chromatic's
 * Storybook.
 *
 * An ordinary module both `./server.ts` and the stories import, not the mock itself: a story importing the mock file
 * by its path gets a second copy, whose script the actions never see. Here under `__mocks__/`, so it stays out of the
 * production image and its `next build` (`.dockerignore`), and out of ESLint's app-only rules.
 */
import createClient from "openapi-fetch";
import { fn } from "storybook/test";
import type { paths } from "@/lib/api/schema";

type Method = "GET" | "PUT" | "POST" | "DELETE" | "PATCH";

/** What the API answers: its status, and its JSON body, if any (a 2xx body is the action's `data`, any other its `error`). */
export interface Reply {
  status: number;
  body?: unknown;
}

/** Replies by method and path, as the actions write them: `"PUT /clubs/{clubId}/join-link"`. */
export type ApiScript = Partial<Record<`${Method} ${keyof paths}`, Reply>>;

let script: ApiScript = {};

/** Every call the actions made: `(method, path, { params, body })`, the path as written. What a play asserts on. */
export const apiCall = fn<(method: Method, path: string, sent: { params: unknown; body?: unknown }) => void>().mockName("api");

/**
 * Scripts the API for one story. Returns the cleanup, which `beforeEach` runs when the story is left (Storybook docs,
 * `beforeEach`), so the next story starts from nothing scripted.
 */
export function scriptApi(next: ApiScript): () => void {
  script = next;
  return () => {
    script = {};
  };
}

/** The client the actions get. Nothing it sends leaves the browser: every request is answered, or never, here. */
export const scriptedClient = createClient<paths>({ baseUrl: "https://api.invalid" });

scriptedClient.use({
  async onRequest({ request, schemaPath, params }) {
    const method = request.method as Method;
    // A form (a file upload) is noted as its fields, a JSON body as itself.
    const form = request.headers.get("content-type")?.startsWith("multipart/form-data") ? await request.clone().formData() : undefined;
    const body = form ? undefined : await request.clone().text();
    apiCall(method, schemaPath, form ? { params, body: Object.fromEntries(form) } : body ? { params, body: JSON.parse(body) } : { params });
    const reply = script[`${method} ${schemaPath}` as keyof ApiScript];
    if (!reply) return new Promise<never>(() => {});
    // A 204 has no body: `Response` refuses one.
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "Content-Type": "application/json" },
    });
  },
});
