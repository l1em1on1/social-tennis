import createClient, { type Client, type Middleware } from "openapi-fetch";
import type { paths } from "../../src/lib/api/schema";

/** The real API, as a test calls it. */
export type Api = Client<paths>;

/** The real API, on the compose network. Only the real project's specs and the guides reach it. */
const API_URL = process.env.E2E_API_URL ?? "http://api:8080";

/**
 * A test calls the API to arrange or check what its pages then show, so an answer that isn't a success fails the test
 * there and then, saying what was asked and what the API said. A 4xx or 5xx is a response, not a fetch error, so it is
 * caught in `onResponse` (openapi-fetch's docs, "Middleware & Auth: Throwing"): the caller's `data` is then there
 * whenever the route answers with a body.
 */
const failOnRefusal: Middleware = {
  async onResponse({ request, response }) {
    if (!response.ok) {
      const said = await response.clone().text();
      throw new Error(`${request.method} ${new URL(request.url).pathname}: HTTP ${response.status}${said ? ` ${said}` : ""}`);
    }
  },
};

/**
 * The API as whoever holds `session` (an API session token, as `st_session` holds it), or as nobody. Typed by the
 * contract the web app is (`paths`, ADR-0001), so a call that the API's routes or bodies no longer allow fails `tsc`.
 */
export function api(session?: string): Api {
  const client = createClient<paths>({ baseUrl: API_URL, headers: session ? { Authorization: `Bearer ${session}` } : undefined });
  client.use(failOnRefusal);
  return client;
}

/**
 * The API as the suite's Admin, whose session global-setup.ts made. A function, not a client made once: global-setup.ts
 * imports this module before it signs the Admin in.
 */
export const asAdmin = (): Api => api(process.env.E2E_ADMIN_SESSION);
