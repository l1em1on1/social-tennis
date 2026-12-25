import type { FullConfig } from "@playwright/test";
import { asAdmin, type Api } from "./api";
import { signInThroughApi } from "./auth";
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

/** Waits until this address answers with a success, and fails with the last answer it gave if it never does. */
async function waitFor(url: string, timeoutMs = 180_000): Promise<void> {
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
 * The real API starts with no Club (an Admin creates it), and most specs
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
async function ensureAClub(): Promise<void> {
  if (!process.env.DATABASE_URL) return;

  const email = process.env.E2E_ADMIN_EMAIL ?? "admin@example.com";
  process.env.E2E_ADMIN_SESSION = (await signInThroughApi(email)).token;
  const admin = asAdmin();

  // The first Club listed: what a manager persona manages (see join.ts).
  let clubId = (await admin.GET("/clubs")).data!.clubs[0]?.id;
  if (!clubId) {
    const created = await admin.POST("/clubs", { body: { name: "Riverside Tennis Club" } }).catch((refused: Error) => {
      throw new Error(`Creating the suite's Club failed (${refused.message}). Is ${email} in the api's Auth__AdminEmails?`);
    });
    clubId = created.data!.id;
  }
  process.env.E2E_CLUB_ID = clubId;
  await ensureCourts(admin, clubId);
}

/**
 * The suite's Club's courts, for its Socials to pick: any missing is added, and any not as `SUITE_COURTS` says
 * (changed, say, by a run stopped part way) is put back, since the database outlives a run.
 */
async function ensureCourts(admin: Api, clubId: string): Promise<void> {
  const { courts } = (await admin.GET("/clubs/{clubId}/courts", { params: { path: { clubId } } })).data!;
  for (const court of SUITE_COURTS) {
    const there = courts.find((each) => each.number === court.number);
    if (there && there.surface === court.surface && there.lights === court.lights) continue;
    if (there) {
      await admin.PUT("/clubs/{clubId}/courts/{courtId}", { params: { path: { clubId, courtId: there.id } }, body: court });
    } else {
      await admin.POST("/clubs/{clubId}/courts", { params: { path: { clubId } }, body: court });
    }
  }
}

/** A run of the logic project alone calls functions, and needs no stack up (playwright.config.ts). */
const needsTheStack = (config: FullConfig): boolean => config.filteredProjects.some((project) => project.name !== "logic");

/** Before any test: waits for the stack, where the tests picked need one, and makes the suite's Club. */
export default async function globalSetup(config: FullConfig): Promise<void> {
  if (!needsTheStack(config)) return;
  await Promise.all(targets.map((url) => waitFor(url)));
  await ensureAClub();
}
