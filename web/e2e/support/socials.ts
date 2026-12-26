import type { Browser, Page, TestInfo } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { asAdmin } from "./api";
import { logIn, personaEmail, uniqueName } from "./auth";
import { suiteClub } from "./scenarios";

export type Weekday = components["schemas"]["Weekday"];

export const inTheClub = (): { path: { clubId: string } } => ({ path: { clubId: suiteClub() } });

/**
 * Three days from now where the Club is: a Social's first week is then open
 * from its creation, and starts long after the test has finished, so no change
 * to it is refused for a start gone by.
 */
export const weekdayAhead = (): Weekday =>
  new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" }) as Weekday;

/** In a browser of their own. No Level unless given. */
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
