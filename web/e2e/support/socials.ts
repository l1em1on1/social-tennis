import type { Browser, Page, TestInfo } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { asAdmin } from "./api";
import { logIn, personaEmail, uniqueName } from "./auth";
import { suiteClub } from "./scenarios";

/** A day of the week as the API names it, and as en-GB writes it in full: "Monday". */
export type Weekday = components["schemas"]["Weekday"];

/** The suite's Club, as the path of a request about it. */
export const inTheClub = (): { path: { clubId: string } } => ({ path: { clubId: suiteClub() } });

/**
 * A weekday three days from now where the Club is: a Social's first week is then open from its creation, and
 * starts long after the test has finished, so no change to it is refused for a start gone by.
 */
export const weekdayAhead = (): Weekday =>
  new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" }) as Weekday;

/**
 * A member of the suite's Club, added through the API as its Admin would, with the Level its manager gave them there
 * (none unless given), signed in in a browser of their own as the Player they hold.
 */
export async function memberSignedIn(
  browser: Browser,
  testInfo: TestInfo,
  base: string,
  level: number | null = null,
): Promise<{ page: Page; name: string; email: string; playerId: string; close: () => Promise<void> }> {
  const email = personaEmail(testInfo, "social-member");
  const name = uniqueName(testInfo, base);
  const { playerId } = (await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name, email } })).data!;
  if (level !== null)
    await asAdmin().PUT("/clubs/{clubId}/members/{playerId}/level", {
      params: { path: { clubId: suiteClub(), playerId } },
      body: { level },
    });
  const context = await browser.newContext();
  const page = await context.newPage();
  await logIn(page, testInfo, email);
  return { page, name, email, playerId, close: () => context.close() };
}
