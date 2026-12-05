import { takeNewestMagicLink } from "./auth";
import { SUITE_COURTS } from "./courts";

/**
 * Compose already holds the runner back until both web builds and the api
 * report healthy. This repeats the wait for runs that bypass that: a target
 * overridden with E2E_*_URL, or `run --no-deps`.
 */
const targets = [
  // web's /health says web is up and reaches its API: the mock here, the real one below.
  `${process.env.E2E_MOCK_URL ?? "http://web-mock:3000"}/health`,
  `${process.env.E2E_REAL_URL ?? "http://web-e2e:3000"}/health`,
  `${process.env.E2E_API_URL ?? "http://api:8080"}/health/ready`,
];

async function waitFor(url: string, timeoutMs = 180_000) {
  const deadline = Date.now() + timeoutMs;
  let last = "no response";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${url} not ready after ${timeoutMs / 1000}s (${last})`);
}

/**
 * The real API starts with no Club (an Admin creates it, #18), and most specs
 * need one to ask to join. So the suite's Admin creates it, through the API as
 * a person would: sign in as the address the compose file lists in
 * Auth__AdminEmails, then POST /clubs. Same name as the mocked API's Club.
 *
 * Skipped when one exists already (the database outlives a run), and when
 * there is no database to sign in through (a mock-only run).
 *
 * The workers get the Admin's session and the Club's id, for granting the roles
 * a test's email names (auth.ts): Playwright passes env set here to them.
 */
async function ensureAClub() {
  if (!process.env.DATABASE_URL) return;

  const api = process.env.E2E_API_URL ?? "http://api:8080";
  const email = process.env.E2E_ADMIN_EMAIL ?? "admin@example.com";
  const json = { "Content-Type": "application/json" };

  const requested = await fetch(`${api}/auth/magic-link`, { method: "POST", headers: json, body: JSON.stringify({ email }) });
  if (!requested.ok) throw new Error(`Requesting the Admin's sign-in link failed: HTTP ${requested.status}`);
  const token = await takeNewestMagicLink(email);
  const redeemed = await fetch(`${api}/auth/sessions`, { method: "POST", headers: json, body: JSON.stringify({ token }) });
  if (!redeemed.ok) throw new Error(`Signing in as the Admin failed: HTTP ${redeemed.status}`);
  const session = (await redeemed.json()) as { token: string };
  const authorized = { ...json, Authorization: `Bearer ${session.token}` };

  const listed = await fetch(`${api}/clubs`, { headers: authorized });
  const { clubs } = (await listed.json()) as { clubs: { id: string }[] };
  process.env.E2E_ADMIN_SESSION = session.token;
  // The first Club listed: what a manager persona manages (see join.ts).
  let clubId = clubs[0]?.id;
  if (!clubId) {
    const created = await fetch(`${api}/clubs`, {
      method: "POST",
      headers: authorized,
      body: JSON.stringify({ name: "Riverside Tennis Club" }),
    });
    if (!created.ok) {
      throw new Error(`Creating the suite's Club failed: HTTP ${created.status}. Is ${email} in the api's Auth__AdminEmails?`);
    }
    clubId = ((await created.json()) as { id: string }).id;
  }
  process.env.E2E_CLUB_ID = clubId;
  await ensureCourts(api, authorized, clubId);
}

/**
 * The suite's Club's courts (#352), for its Socials to pick: any missing is added, and any not as `SUITE_COURTS` says
 * (closed, say, by a run stopped part way) is put back, since the database outlives a run.
 */
async function ensureCourts(api: string, headers: Record<string, string>, clubId: string) {
  const listed = await fetch(`${api}/clubs/${clubId}/courts`, { headers });
  if (!listed.ok) throw new Error(`Listing the suite's Club's courts failed: HTTP ${listed.status}`);
  const { courts } = (await listed.json()) as {
    courts: { id: string; number: number | string; surface: string; lights: boolean; disabled: boolean }[];
  };
  for (const court of SUITE_COURTS) {
    const there = courts.find((each) => Number(each.number) === court.number);
    if (there && there.surface === court.surface && there.lights === court.lights && !there.disabled) continue;
    const saved = there
      ? await fetch(`${api}/clubs/${clubId}/courts/${there.id}`, {
          method: "PUT",
          headers,
          body: JSON.stringify({ ...court, disabled: false }),
        })
      : await fetch(`${api}/clubs/${clubId}/courts`, { method: "POST", headers, body: JSON.stringify(court) });
    if (!saved.ok) throw new Error(`Giving the suite's Club its court ${court.number} failed: HTTP ${saved.status}`);
  }
}

export default async function globalSetup() {
  await Promise.all(targets.map((url) => waitFor(url)));
  await ensureAClub();
}
