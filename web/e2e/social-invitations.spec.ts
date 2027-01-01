import { invitationWords } from "@/words/social-management";
import { whoForWords } from "@/words/social-options";
import { pageErrorWords } from "@/words/page-errors";
import { weekShareWords } from "@/words/social-week-share";
import { clubStatsWords } from "@/words/club-stats";
import { expect, test } from "./support/chromatic";
import { asAdmin } from "./support/api";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { navigationWords } from "@/words/navigation";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { courtIdsOf } from "./support/courts";
import { mainNav } from "./support/nav";
import { inTheClub, memberSignedIn, weekdayAhead } from "./support/socials";
import { notificationWords } from "@/words/notifications";

test.use({ disableAutoSnapshot: true });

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
        drawsUseSocialRating: false,
        showRatingsToMembers: false,
      },
    })
  ).data!;
  const ivy = await memberSignedIn(browser, testInfo, "Ivy Invited");
  const ned = await memberSignedIn(browser, testInfo, "Ned Uninvited");

  // A manager of the Club invites Ivy from the Social's page, by name.
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await page.goto(`/manage/socials/${socialId}`);
  const invited = page.getByRole("region", { name: invitationWords.label });
  await expect(invited).toContainText("Only those invited see this social and can reply");
  await expect(invited).toContainText(clubStatsWords.invitationHint);
  await invited.getByLabel(invitationWords.invite).selectOption({ label: `${ivy.name} (${ivy.email})` });
  await invited.getByRole("button", { name: invitationWords.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: `All set! ${ivy.name} is invited.` })).toBeVisible();
  await expect(page.getByRole("list", { name: invitationWords.list(social) })).toContainText(ivy.name);
  await expectNoSeriousA11yViolations(page);

  const bell = ivy.page.getByRole("banner").getByRole("link", { name: notificationWords.title });
  await expect(async () => {
    // The app is still open, and brought back to the front.
    await ivy.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(bell).toHaveAccessibleName(notificationWords.unread("1"), { timeout: 1_000 });
  }).toPass();
  await bell.click();
  const told = ivy.page.getByRole("listitem").filter({ hasText: `You're invited to ${social}` });
  await expect(told).toContainText(notificationWords.new);
  await expect(bell).toHaveAccessibleName(notificationWords.title);
  await expect(told).toContainText(notificationWords.new);
  await expectNoSeriousA11yViolations(ivy.page);
  await told.getByRole("link", { name: /^See the social/ }).click();
  await expect(ivy.page).toHaveURL(new RegExp(`/socials/${socialId}`));
  // Back again, it's old news.
  await bell.click();
  await expect(told).toBeVisible();
  await expect(told).not.toContainText(notificationWords.new);

  // Ivy finds it on the Socials tab and replies In, though she has no level for it: her invitation lets her.
  await mainNav(ivy.page).getByRole("link", { name: navigationWords.socials }).click();
  const card = ivy.page.getByRole("region", { name: social });
  await expect(card).toContainText(whoForWords.invited.member);
  await card.getByRole("link", { name: /^Reply: / }).click();
  await ivy.page.getByRole("region", { name: ivy.name }).getByRole("button", { name: "In", exact: true }).click();
  await expect(ivy.page.getByRole("status").filter({ hasText: `Got it! ${ivy.name} is in.` })).toBeVisible();

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto(`/manage/socials/${socialId}/weeks/${date}`);
  let shared = "";
  page.once("dialog", async (dialog) => {
    shared = dialog.defaultValue();
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: weekShareWords.title }).click();
  expect(shared).toBe(new URL(`/socials/${socialId}/weeks/${date}`, ivy.page.url()).href);

  await ivy.page.goto(shared);
  await expect(ivy.page.getByRole("region", { name: ivy.name })).toBeVisible();
  await expect(ivy.page.getByText(weekShareWords.title, { exact: true })).toHaveCount(0);

  // Ned, not invited, finds it nowhere, and its pages aren't there for him.
  await mainNav(ned.page).getByRole("link", { name: navigationWords.socials }).click();
  await expect(ned.page.getByRole("heading", { name: "Socials", level: 1 })).toBeVisible();
  await expect(ned.page.getByRole("region", { name: social })).toHaveCount(0);
  for (const path of [`/socials/${socialId}`, shared]) {
    await ned.page.goto(path);
    await expect(ned.page.getByRole("heading", { name: pageErrorWords.missing }), path).toBeVisible();
  }

  for (const member of [ivy, ned]) await member.close();
});
