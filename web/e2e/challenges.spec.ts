import type { Page } from "@playwright/test";
import { challengeNotices, challengeWords as words } from "@/words/challenges";
import { expect, test } from "./support/chromatic";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { clubManager, clubPlayer, type Player, today } from "./support/scenarios";

test.use({ disableAutoSnapshot: true });

async function pick(page: Page, label: string, { name }: Player): Promise<void> {
  await page.getByRole("combobox", { name: label }).pressSequentially(name);
  await page.getByRole("option", { name }).click();
}

const said = (page: Page, text: string): Promise<void> => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

test("doubles: everyone says yes, one of them moves it, then another calls it off", async ({ page, browser }) => {
  test.slow();
  const manager = await clubManager();
  const [ann, bea, cal, dee] = [
    await clubPlayer(manager, "Ann Asks"),
    await clubPlayer(manager, "Bea Beside"),
    await clubPlayer(manager, "Cal Across"),
    await clubPlayer(manager, "Dee Across"),
  ];

  await ann.signIn(page);
  await page.goto("/");
  await page.getByRole("link", { name: words.challenge }).click();
  await page.getByRole("radio", { name: words.form.doubles }).click({ force: true });
  await pick(page, words.form.partner, bea);
  await pick(page, words.form.firstOpponent, cal);
  await pick(page, words.form.secondOpponent, dee);
  await page.getByLabel(words.when.date).fill(today());
  await page.getByRole("radio", { name: words.form.games }).click({ force: true });
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: words.form.send }).click();
  await said(page, challengeNotices.words.done.made);
  const url = new URL(page.url()).pathname;

  for (const player of [bea, dee]) {
    await (
      await player.api()
    ).PUT("/challenges/{challengeId}/players/{playerId}/accepted", {
      params: { path: { challengeId: url.split("/").at(-1)!, playerId: player.playerId } },
    });
  }
  const other = await (await browser.newContext()).newPage();
  await cal.signIn(other);
  await other.goto("/");
  const card = other.getByRole("region", { name: words.card.title });
  await expect(card.getByText(words.state.yours)).toBeVisible();
  await card.getByRole("link", { name: ann.name }).click();
  await expect(other.getByText(words.waitingFor(cal.name))).toBeVisible();
  await expectNoSeriousA11yViolations(other);
  await other.getByRole("button", { name: words.answer.yes.one }).click();
  await said(other, challengeNotices.words.done.accepted);
  await expect(other.getByText(words.on)).toBeVisible();

  await other.getByLabel(words.when.court.label).fill("Court 9");
  await other.getByRole("button", { name: words.when.save }).click();
  await said(other, challengeNotices.words.done.changed);
  await page.goto(url);
  await expect(page.getByText("Court 9")).toBeVisible();

  await page.getByRole("button", { name: words.cancel.open }).click();
  await page.getByRole("dialog", { name: words.cancel.title }).getByRole("button", { name: words.cancel.confirm }).click();
  await said(page, challengeNotices.words.done.cancelled);
  await other.reload();
  await expect(other.getByText(words.ended.Cancelled(ann.name))).toBeVisible();
});

test("saying no calls it off, and only its players see it", async ({ page, browser }) => {
  const manager = await clubManager();
  const [ann, bob, eve] = [
    await clubPlayer(manager, "Ann Asks"),
    await clubPlayer(manager, "Bob Busy"),
    await clubPlayer(manager, "Eve Else"),
  ];
  const made = await (
    await ann.api()
  ).POST("/clubs/{clubId}/players/{playerId}/challenges", {
    params: { path: { clubId: process.env.E2E_CLUB_ID!, playerId: ann.playerId } },
    body: { kind: "Private", partnerId: null, opponentIds: [bob.playerId], date: today(), startTime: null, court: null, scoreFormat: null },
  });
  const url = `/challenges/${made.data!.id}`;

  await bob.signIn(page);
  await page.goto(url);
  await page.getByRole("button", { name: words.answer.no }).click();
  await page.getByRole("dialog", { name: words.answer.noTitle }).getByRole("button", { name: words.answer.noConfirm }).click();
  await said(page, challengeNotices.words.done.declined);
  await expect(page.getByText(words.ended.Declined(bob.name))).toBeVisible();

  const outsider = await (await browser.newContext()).newPage();
  await eve.signIn(outsider);
  expect((await outsider.goto(url))!.status()).toBe(404);
  const search = (player: Player): Promise<number> =>
    outsider.request
      .get(`/challenges/candidates?club=${process.env.E2E_CLUB_ID}&player=${player.playerId}&q=a`)
      .then((answer) => answer.status());
  expect([await search(eve), await search(ann)]).toEqual([200, 404]);
});
