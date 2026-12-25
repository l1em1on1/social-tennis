/** What the API, or the ingress in front of it, answers when it couldn't serve the request this time. */
const FAILED_FOR_NOW = [500, 502, 503, 504];

/** How long to wait before each further try. */
const PAUSES_MS = [250, 1_000, 2_500];

/** No further try once this long has gone by: whoever is waiting has waited for a cold start already. */
const GIVE_UP_AFTER_MS = 20_000;

/**
 * `fetch` for the API's clients, which asks again when a read fails. Both apps and the database sleep when nobody is
 * using them (ADR-0019), and a request sent as one stops or wakes can fail where the same one a moment later works.
 *
 * Only a GET is sent again. A write that failed may still have been made, so it's sent once and its failure shown.
 *
 * Each failure is logged, without the query, so web's log says how often this happens.
 */
export async function fetchRetryingReads(request: Request): Promise<Response> {
  if (request.method !== "GET") return fetch(request);

  const startedAt = performance.now();
  for (let attempt = 0; ; attempt++) {
    // The first try is memoized: Next answers a render's identical GETs with one request. A later try would get that same
    // failure back, so it passes a signal, which opts out (Next.js source, `dedupe-fetch.ts`).
    const init = attempt === 0 ? undefined : { signal: request.signal };
    const last = attempt === PAUSES_MS.length;
    /** Whether it has been trying for as long as it may. */
    const outOfTime = (): boolean => performance.now() - startedAt > GIVE_UP_AFTER_MS;

    let failure: unknown;
    try {
      const response = await fetch(request, init);
      if (!FAILED_FOR_NOW.includes(response.status) || last || outOfTime()) return response;
      failure = response.status;
      // Unread, so the connection can go. Not awaited: a memoized answer is shared, and cancelling waits for every reader.
      void response.body?.cancel();
    } catch (error) {
      if (last || outOfTime()) throw error;
      // `fetch` says only "fetch failed": its cause is what happened.
      failure = error instanceof Error ? String(error.cause ?? error) : error;
    }

    console.warn(`GET ${new URL(request.url).pathname} failed, so it's asked again.`, failure);
    await new Promise((resolve) => setTimeout(resolve, PAUSES_MS[attempt]));
  }
}
