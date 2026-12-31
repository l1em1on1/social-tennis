import { levelRangeWords } from "@/words/levels";
import { grantRole, ROLE_NAMES, memberActionWords } from "@/words/club-roles";
import { expect, test } from "./support/chromatic";
import type { Locator, Page } from "@playwright/test";
import { levelWords, saveLevelLabel } from "@/words/members";
import { memberSearchWords } from "@/words/member-search";
import { asAdmin } from "./support/api";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer } from "./support/league";
import { weekdayAhead } from "./support/socials";
import { openMember } from "./support/members";
import { coachingWords as words, manageCoachingWords as manage, manageCoachingNotices, audienceWords } from "@/words/coaching";
import { followWords } from "@/words/follow";
import { otherReplyWords, replyWords } from "@/words/replies";

test.use({ disableAutoSnapshot: true });

const COACHING = `/manage/clubs/${process.env.E2E_CLUB_ID}/coaching`;

const said = (page: Page, text: string): Locator => page.getByRole("status").filter({ hasText: text });

// The default Monday session can already be under way, when replies are closed.
async function setUpcomingSession(page: Page, name: string): Promise<void> {
  await page.getByLabel(manage.form.session.name.label).fill(name);
  await page.getByLabel(manage.form.session.weekday.label).selectOption(weekdayAhead());
}

test("a coaching manager sets the timetable, a member replies, sees it on Home, and hears when the week is called off", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const coachEmail = personaEmail(testInfo, "coaching");
  const coachName = uniqueName(testInfo, "Casey Coaching");
  const memberEmail = personaEmail(testInfo, "coached");
  const memberName = uniqueName(testInfo, "Mo Coached");
  const session = uniqueName(testInfo, "Improvers");

  const manager = await (await browser.newContext()).newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, coachName, coachEmail);
  await addClubPlayer(manager, memberName, memberEmail);
  await openMember(manager, coachName);
  await manager.getByRole("button", { name: memberActionWords.roleFor(coachEmail) }).click();
  await manager
    .getByRole("dialog", { name: memberActionWords.roleFor(coachName) })
    .getByRole("button", { name: grantRole("CoachingManager") })
    .click();
  await expect(manager.getByText(ROLE_NAMES.CoachingManager, { exact: true })).toBeVisible();

  const coach = await (await browser.newContext()).newPage();
  await logIn(coach, testInfo, coachEmail);
  await coach.goto("/manage");
  await expect(coach.getByRole("link", { name: /^New (league|social)$/ })).toHaveCount(0);
  await coach.getByRole("link", { name: manage.section.manage }).click();
  await coach.getByRole("link", { name: manage.timetable.add }).click();
  await expectNoSeriousA11yViolations(coach);
  await setUpcomingSession(coach, session);
  await coach.getByLabel(manage.form.session.places.label).fill("1");
  await coach.getByRole("button", { name: manage.form.save }).click();
  await expect(said(coach, manageCoachingNotices.words.done.saved)).toBeVisible();
  await coach.getByRole("link", { name: manage.coaches.add }).click();
  await coach.getByLabel(manage.form.coach.name.label).fill(coachName);
  await coach.getByLabel(manage.form.coach.email.label).fill(coachEmail);
  await coach.getByRole("button", { name: manage.form.save }).click();
  await expect(coach.getByRole("link", { name: coachName })).toBeVisible();

  await logIn(page, testInfo, memberEmail);
  await page.goto("/socials");
  await page.getByRole("main").getByRole("link", { name: words.link.title }).click();
  const card = page.getByRole("region", { name: session });
  await expect(page.getByRole("link", { name: `${words.coaches.email(coachName)}: ${coachEmail}` })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  const reply = card.getByRole("group", { name: words.you.coming }).first();
  await reply.getByRole("button", { name: "Maybe" }).click();
  await expect(reply.getByRole("button", { name: `Maybe${replyWords.now}` })).toBeVisible();
  await expect(card.getByText("0 coming · 1 place left").first()).toBeVisible();
  await expect(card.getByRole("button", { name: followWords.unfollow })).toBeVisible();
  await reply.getByRole("button", { name: "In" }).click();
  await expect(card.getByText("1 coming · Full")).toBeVisible();
  await page.goto("/");
  const next = page.getByRole("region", { name: words.next.title });
  await expect(next).toContainText(session);
  await expect(next).toContainText(words.you.said.In);
  await next.getByRole("link", { name: words.next.see }).click();
  await expect(card).toBeVisible();

  await coach.getByRole("link", { name: session }).click();
  await expect(coach.getByText(memberName).first()).toBeVisible();
  // In for the next week, and following, so waited for in those after it.
  await coach.getByText(otherReplyWords.noReply(1)).first().click();
  await expect(coach.getByRole("list", { name: otherReplyWords.noReply(1) }).first()).toContainText(memberName);
  await coach.getByRole("button", { name: manage.session.callOff }).first().click();
  await expect(said(coach, manageCoachingNotices.words.done["called-off"])).toBeVisible();

  await page.reload();
  await expect(card.getByText(words.off, { exact: true })).toBeVisible();
  await expect(async () => {
    await page.goto("/notifications");
    await expect(page.getByRole("main").getByText(`${session} is off on `).first()).toBeVisible({ timeout: 1_000 });
  }).toPass();
});

test("coaching works without script, and only for those who manage it", async ({ page, browser }, testInfo) => {
  test.slow();
  const session = uniqueName(testInfo, "Mini Tennis");
  const email = personaEmail(testInfo, "scriptless");
  const name = uniqueName(testInfo, "Nell Noscript");
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(page, name, email);

  const plainManager = await (
    await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() })
  ).newPage();
  await plainManager.goto(`${COACHING}/sessions/new`);
  await setUpcomingSession(plainManager, session);
  await plainManager.getByLabel(manage.form.session.audience.label).selectOption({ label: audienceWords.Juniors });
  await plainManager.getByLabel(manage.form.session.endTime.label).fill("17:00");
  await plainManager.getByRole("button", { name: manage.form.save }).click();
  await expect(plainManager.getByText(manage.form.session.errors.endTime)).toBeVisible();
  await plainManager.goto(`${COACHING}/sessions/new`);
  await setUpcomingSession(plainManager, session);
  await plainManager.getByLabel(manage.form.session.audience.label).selectOption({ label: audienceWords.Juniors });
  await plainManager.getByRole("button", { name: manage.form.save }).click();
  await expect(plainManager.getByRole("link", { name: session })).toBeVisible();

  const scripted = await browser.newContext();
  const member = await scripted.newPage();
  await logIn(member, testInfo, email);
  const plain = await (await browser.newContext({ javaScriptEnabled: false, storageState: await scripted.storageState() })).newPage();
  await plain.goto("/coaching");
  const card = plain.getByRole("region", { name: session });
  const reply = card.getByRole("group", { name: words.you.coming }).first();
  await reply.getByRole("button", { name: "In" }).click();
  await expect(reply.getByRole("button", { name: `In${replyWords.now}` })).toBeVisible();
  await reply.getByRole("button", { name: "Out" }).click();
  await expect(reply.getByRole("button", { name: `Out${replyWords.now}` })).toBeVisible();

  expect((await plain.goto(COACHING))?.status()).toBe(404);
  const { data } = await asAdmin().GET("/clubs/{clubId}/coaching", { params: { path: { clubId: process.env.E2E_CLUB_ID! } } });
  expect(data!.sessions.find((found) => found.name === session)?.weeks.flatMap((week) => week.players)).toEqual([]);
  // Whoever runs it sees who said Out.
  await page.goto(COACHING);
  await page.getByRole("link", { name: session }).click();
  await page.getByText(otherReplyWords.out(1)).click();
  await expect(page.getByRole("list", { name: otherReplyWords.out(1) })).toHaveText(name);
});

test("a session for some levels is there only for players at them, and one without replies is just to read", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const session = uniqueName(testInfo, "Match Play");
  const email = personaEmail(testInfo, "leveled");
  const name = uniqueName(testInfo, "Lee Leveled");
  const manager = await (await browser.newContext()).newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, name, email);
  await manager.goto(`${COACHING}/sessions/new`);
  await setUpcomingSession(manager, session);
  await manager.getByLabel(levelRangeWords.ends.minLevel).selectOption("4");
  await manager.getByLabel(levelRangeWords.ends.maxLevel).selectOption("5");
  await manager.getByRole("checkbox", { name: manage.form.session.takesReplies.label }).uncheck();
  await manager.getByRole("button", { name: manage.form.save }).click();
  await expect(said(manager, manageCoachingNotices.words.done.saved)).toBeVisible();

  await logIn(page, testInfo, email);
  await page.goto("/coaching");
  const card = page.getByRole("region", { name: session });
  await expect(page.getByRole("heading", { name: words.title, level: 1 })).toBeVisible();
  await expect(card).toHaveCount(0);

  await openMember(manager, name);
  await manager.getByRole("button", { name: levelWords.open(name) }).click();
  const level = manager.getByRole("dialog", { name: levelWords.title(name) });
  await level.getByLabel(memberSearchWords.level).selectOption("4");
  await level.getByRole("button", { name: saveLevelLabel(name) }).click();
  await expect(manager.getByRole("status").getByText(name, { exact: true })).toBeVisible();
  await page.reload();
  await expect(card.getByText("Levels 4–5")).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  await manager.goto(COACHING);
  await manager.getByRole("link", { name: session }).click();
  await manager.getByRole("checkbox", { name: manage.form.session.takesReplies.label }).check();
  await manager.getByRole("button", { name: manage.form.save }).click();
  await expect(said(manager, manageCoachingNotices.words.done.saved)).toBeVisible();
  await page.reload();
  await card.getByRole("button", { name: "In" }).first().click();
  await expect(card.getByText("1 coming", { exact: true })).toBeVisible();
});
