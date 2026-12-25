import { createHash, randomBytes } from "node:crypto";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { api, asAdmin } from "./api";
import { inTheDatabase } from "./database";

/**
 * The email a test logs in with. The local part picks the roles: "manager" is
 * a manager of the shared Club and "admin" an Admin, which `logIn` has the
 * suite's Admin grant; anything else has none. Every login is a new User with
 * no Player: see
 * `addFirstPlayer`. A random `+tag` keeps tests from sharing a User in the one
 * database. (The mock's fixed personas are fixed emails: mock-api/fixture.ts.)
 */
export function personaEmail(testInfo: TestInfo, persona: string): string {
  return `${persona}+${randomBytes(4).toString("hex")}@example.com`;
}

/**
 * Requests a sign-in link through the real login form and returns the address
 * the email would carry.
 *
 * mock: the mocked API accepts any token, so the email address stands in.
 * real: the e2e stack sends no email, so the test takes the link's place. The
 *   API stores only SHA-256(token); the test overwrites the hash of the token
 *   the form just created with the hash of one it knows. Everything but
 *   delivery runs for real: the form, the API request, the redemption, the
 *   session cookie, /auth/me.
 */
export async function requestSignInLink(page: Page, testInfo: TestInfo, email: string): Promise<string> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  return emailedLinkFor(testInfo, email);
}

/**
 * The address the sign-in email just requested for `email` would carry: the
 * verify page, with the code of the Club join link the sign-in started from,
 * if any. The API puts it in the email; its integration tests check
 * that, since the e2e stack sends none.
 */
export async function emailedLinkFor(testInfo: TestInfo, email: string, join?: string): Promise<string> {
  const back = join ? `&join=${join}` : "";
  if (testInfo.project.name === "mock") {
    return `/auth/verify?token=${encodeURIComponent(email)}${back}`;
  }
  const token = await takeNewestMagicLink(email);
  return `/auth/verify?token=${encodeURIComponent(token)}${back}`;
}

/**
 * Logs in: requests a link, opens it, and presses "Sign in" on the page it
 * lands on. Against the real API it then grants the roles the email names,
 * which take effect on the next page: the mock gave them already.
 */
export async function logIn(page: Page, testInfo: TestInfo, email: string): Promise<void> {
  await page.goto(await requestSignInLink(page, testInfo, email));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  if (testInfo.project.name !== "mock" && (await grantRolesNamedInEmail(email))) {
    await page.reload();
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  }
}

/**
 * A Player name no other test or retry shares. The Manage page lists every
 * request in the Club, and the database outlives a test, so a fixed name could
 * match a leftover from a failed attempt: a random suffix.
 */
export function uniqueName(testInfo: TestInfo, base: string): string {
  return `${base} ${randomBytes(3).toString("hex")}`;
}

/** Answers Home's first-sign-in question, which makes `name` the Acting Player. */
export async function addFirstPlayer(page: Page, name: string): Promise<void> {
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("acting-player")).toHaveAttribute("title", name);
}

/** On Profiles: adds another Player to the login. */
export async function addAnotherPlayer(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Add another player" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a player" });
  await sheet.getByLabel("Name").fill(name);
  await sheet.getByRole("button", { name: "Add player" }).click();
  // .first(): a Player already in a Club lists it in a nested item that names them too.
  await expect(page.getByRole("listitem").filter({ hasText: name }).first()).toBeVisible();
}

/**
 * Stands in for reading the email: makes the newest unused sign-in link for
 * this address redeemable with a token the caller knows, and returns it.
 */
export async function takeNewestMagicLink(email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await replaceInNewestMagicLink(email, "TokenHash", token);
  return token;
}

/**
 * Signs in through the API, as the login form and the verify page do, with the link taken in place of the email
 * (`takeNewestMagicLink`), and returns the session: the token the API takes, which `st_session` holds in a browser.
 * Counts toward the sign-in ceiling as the form does (`Auth:MagicLinkRequestsPerMinute`).
 */
export async function signInThroughApi(email: string): Promise<{ token: string; expiresAt: string }> {
  const anybody = api();
  await anybody.POST("/auth/magic-link", { body: { email } });
  const { data } = await anybody.POST("/auth/sessions", { body: { token: await takeNewestMagicLink(email) } });
  return data!;
}

/** The id of the User with this email: signing in makes the User, and so does being added to a Club by name and email. */
export async function userIdOf(email: string): Promise<string> {
  const { data } = await asAdmin().GET("/users", { params: { query: { q: email } } });
  const user = data!.users.find((candidate) => candidate.email === email.toLowerCase());
  if (!user) throw new Error(`No User for ${email}: did they sign in?`);
  return user.id;
}

/**
 * Against the real API, as an Admin would: the suite's Admin (global-setup.ts)
 * makes this User a manager of the suite's Club, or an Admin, as their email's
 * local part says. Returns whether it granted anything.
 */
async function grantRolesNamedInEmail(email: string): Promise<boolean> {
  const local = email.split("@")[0].split("+")[0].toLowerCase();
  const manager = local.includes("manager");
  const admin = local.includes("admin");
  if (!manager && !admin) return false;

  const userId = await userIdOf(email);
  if (manager) await asAdmin().PUT("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId: process.env.E2E_CLUB_ID!, userId } } });
  if (admin) await asAdmin().PUT("/users/{userId}/roles/{role}", { params: { path: { userId, role: "Admin" } } });
  return true;
}

/** As `takeNewestMagicLink`, for the email's code, which works only with the key the browser that asked was given. */
export async function takeNewestSignInCode(email: string, requestKey: string): Promise<string> {
  await replaceInNewestMagicLink(email, "CodeHash", `${requestKey}:12345678`);
  return "1234 5678";
}

/**
 * Has the newest unused sign-in email to this address answer to a link or code the test knows: the database keeps only
 * their hashes, so the one sent can't be read back.
 */
async function replaceInNewestMagicLink(email: string, column: "TokenHash" | "CodeHash", raw: string): Promise<void> {
  const hash = createHash("sha256").update(raw, "utf8").digest("hex");
  const rowCount = await inTheDatabase(
    `UPDATE "MagicLinkTokens" SET "${column}" = $1
     WHERE "Id" = (
       SELECT t."Id" FROM "MagicLinkTokens" t
       WHERE t."Email" = $2 AND t."UsedAt" IS NULL
       ORDER BY t."CreatedAt" DESC LIMIT 1)`,
    [hash, email.toLowerCase()],
  );
  expect(rowCount, `no unused magic-link token for ${email}`).toBe(1);
}
