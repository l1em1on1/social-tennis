// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come from the fixed data.
import { expect, test } from "./support/chromatic";
import type { Browser, Page, TestInfo } from "@playwright/test";
import type { components } from "../src/lib/api/schema";
import { asAdmin } from "./support/api";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { courtIdsOf } from "./support/courts";

test.use({ disableAutoSnapshot: true });

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const inTheClub = () => ({ path: { clubId: process.env.E2E_CLUB_ID! } });

/** A weekday three days from now where the Club is: the Social's first week is open from its creation, and far off. */
const weekdayAhead = () =>
  new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("en-GB", {
    weekday: "long",
    timeZone: "Europe/London",
  }) as components["schemas"]["Weekday"];

/** A member of the suite's Club, added through the API as its Admin would, signed in in a browser of their own. */
async function memberSignedIn(browser: Browser, testInfo: TestInfo, base: string) {
  const email = personaEmail(testInfo, "invited-member");
  const name = uniqueName(testInfo, base);
  const { playerId } = (await asAdmin().POST("/clubs/{clubId}/players", { params: inTheClub(), body: { name, email } })).data!;
  const context = await browser.newContext();
  const page = await context.newPage();
  await logIn(page, testInfo, email);
  return { page, name, email, playerId, close: () => context.close() };
}

test("a Social's manager invites a member to an invitation-only Social, who finds it and replies, and a member not invited can't find it", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const social = uniqueName(testInfo, "Secret Social");
  // Through the API, as the suite's Admin: one court of doubles, invitation only, for levels 4 and 5. Its first week
  // is open from the start.
  const { id: socialId, firstDate: date } = (
    await asAdmin().POST("/clubs/{clubId}/socials", {
      params: inTheClub(),
      body: {
        name: social,
        weekday: weekdayAhead(),
        startTime: "19:00",
        endTime: "21:00",
        roundMinutes: 30,
        courtIds: await courtIdsOf(1),
        format: "FullRedraw",
        riverStart: null,
        singles: "None",
        minLevel: 4,
        maxLevel: 5,
        gender: null,
        invitationOnly: true,
        keepScores: false,
      },
    })
  ).data!;
  const ivy = await memberSignedIn(browser, testInfo, "Ivy Invited");
  const ned = await memberSignedIn(browser, testInfo, "Ned Uninvited");

  // A manager of the Club invites Ivy from the Social's page, by name.
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto(`/manage/socials/${socialId}`);
  const invited = page.getByRole("region", { name: "Invitations" });
  await expect(invited).toContainText("Only those invited see this social and can reply");
  await invited.getByLabel("Invite a member").selectOption({ label: `${ivy.name} (${ivy.email})` });
  await invited.getByRole("button", { name: "Invite them" }).click();
  await expect(page.getByRole("status").filter({ hasText: `All set! ${ivy.name} is invited.` })).toBeVisible();
  await expect(page.getByRole("list", { name: `Invited to ${social}` })).toContainText(ivy.name);
  await expectNoSeriousA11yViolations(page);

  // Ivy finds it on the Socials tab and replies In, though she has no level for it: her invitation lets her.
  await mainNav(ivy.page).getByRole("link", { name: "Socials" }).click();
  const card = ivy.page.getByRole("region", { name: social });
  await expect(card).toContainText("Invited members");
  await card.getByRole("link", { name: /^Reply: / }).click();
  await ivy.page.getByRole("region", { name: ivy.name }).getByRole("button", { name: "In", exact: true }).click();
  await expect(ivy.page.getByRole("status").filter({ hasText: `Got it! ${ivy.name} is in.` })).toBeVisible();

  // Ned, not invited, finds it nowhere, and its pages aren't there for him.
  await mainNav(ned.page).getByRole("link", { name: "Socials" }).click();
  await expect(ned.page.getByRole("heading", { name: "Socials", level: 1 })).toBeVisible();
  await expect(ned.page.getByRole("region", { name: social })).toHaveCount(0);
  for (const path of [`/socials/${socialId}`, `/socials/${socialId}/weeks/${date}`]) {
    await ned.page.goto(path);
    await expect(ned.page.getByRole("heading", { name: "Page not found" }), path).toBeVisible();
  }

  for (const member of [ivy, ned]) await member.close();
});
