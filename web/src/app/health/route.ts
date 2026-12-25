// Every request asks the API afresh; an answer from a cache would prove nothing.
export const dynamic = "force-dynamic";

/** A health answer is about this moment: nothing on the way may keep it. */
const NO_STORE = { "Cache-Control": "no-store" };

/** Long enough for the API's cold start: both apps scale to zero (ADR-0019). */
const API_TIMEOUT_MS = 25_000;

/**
 * Says whether web is up and can reach the API. The deploy check and the
 * uptime check call it, so each is green only when the browser-facing app
 * can talk to the API over the address and protocol production uses. It asks
 * the API's `/health`, which runs no checks, but an API that has scaled to
 * zero wakes the database as it starts, to check migrations. So the liveness
 * probe stays on `/login`, which wakes nothing.
 *
 * The answer is 200 or 503 and says nothing else: why the API couldn't be
 * reached is in web's log, not in a public response.
 */
export async function GET(): Promise<Response> {
  try {
    const response = await fetch(new URL("/health", process.env.API_URL), {
      cache: "no-store",
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (response.ok) {
      return Response.json({ status: "ok" }, { headers: NO_STORE });
    }
    console.error(`Health: the API answered ${response.status}.`);
  } catch (error) {
    console.error("Health: the API could not be reached.", error);
  }
  return Response.json({ status: "unavailable" }, { status: 503, headers: NO_STORE });
}
