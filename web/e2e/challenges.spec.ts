import type { Page } from "@playwright/test";
import { challengeNotices, challengeWords as words } from "@/words/challenges";
import { stepperWords } from "@/words/controls";
import { confirmScoreWords, resultWords } from "@/words/game";
import { scoreFormWords } from "@/words/score-entry";
import { expect, test } from "./support/chromatic";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { club, clubManager, clubPlayer, type Player, suiteClub, today } from "./support/scenarios";

test.use({ disableAutoSnapshot: true });

async function pick(page: Page, label: string, { name }: Player): Promise<void> {
  await page.getByRole("combobox", { name: label }).pressSequentially(name);
  await page.getByRole("option", { name }).click();
}

/** By its label, as a tap does: the radio itself is hidden, and a forced click on it can land on the bar over it. */
const choose = (page: Page, name: string): Promise<void> =>
  page
    .locator("label")
    .filter({ has: page.getByRole("radio", { name }) })
    .click();

const said = (page: Page, text: string): Promise<void> => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

/** Asked through the API, for the games each wins today. Gives its page. */
async function challenged(from: Player, to: Player, clubId = suiteClub()): Promise<string> {
  const made = await (
    await from.api()
  ).POST("/clubs/{clubId}/players/{playerId}/challenges", {
    params: { path: { clubId, playerId: from.playerId } },
    body: { kind: "Private", partnerId: null, opponentIds: [to.playerId], date: today(), startTime: null, court: null, scoreFormat: null },
  });
  return `/challenges/${made.data!.id}`;
}

/** Through the API: the other says yes, the first side wins 6–4, and the other confirms it. */
async function settled(url: string, from: Player, to: Player): Promise<void> {
  const of = ({ playerId }: Player): { path: { challengeId: string; playerId: string } } => ({
    path: { challengeId: url.split("/").at(-1)!, playerId },
  });
  const [first, second] = [await from.api(), await to.api()];
  const set = { first: 6, second: 4, firstTiebreak: null, secondTiebreak: null };
  await second.PUT("/challenges/{challengeId}/players/{playerId}/accepted", { params: of(to) });
  await first.PUT("/challenges/{challengeId}/players/{playerId}/score", {
    params: of(from),
    body: { sets: [set], retirementWinner: null, version: null },
  });
  const { data } = await second.GET("/challenges/{challengeId}", { params: { path: { challengeId: of(to).path.challengeId } } });
  await second.PUT("/challenges/{challengeId}/players/{playerId}/score/confirmed", {
    params: of(to),
    body: { version: data!.challenge.score!.version },
  });
}

async function addGames(page: Page, { name }: Player, games: number): Promise<void> {
  const more = page
    .getByRole("group", { name: scoreFormWords.set.games({ set: words.score.games, side: name }) })
    .getByRole("button", { name: stepperWords.more });
  for (let game = 0; game < games; game++) await more.click();
}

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
  await choose(page, words.form.doubles);
  await pick(page, words.form.partner, bea);
  await pick(page, words.form.firstOpponent, cal);
  await pick(page, words.form.secondOpponent, dee);
  await page.getByLabel(words.when.date).fill(today());
  await choose(page, words.form.games);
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
  const url = await challenged(ann, bob);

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

test("one enters the score, the other has a different one, and a yes settles it", async ({ page, browser }) => {
  test.slow();
  const manager = await clubManager();
  const [ann, bob] = [await clubPlayer(manager, "Ann Asks"), await clubPlayer(manager, "Bob Answers")];
  const url = await challenged(ann, bob);
  await (
    await bob.api()
  ).PUT("/challenges/{challengeId}/players/{playerId}/accepted", {
    params: { path: { challengeId: url.split("/").at(-1)!, playerId: bob.playerId } },
  });

  await ann.signIn(page);
  await page.goto(url);
  await page.getByRole("link", { name: resultWords.none.enter }).click();
  await addGames(page, ann, 3);
  await addGames(page, bob, 2);
  await page.getByRole("button", { name: scoreFormWords.save.enter }).click();
  await said(page, challengeNotices.words.done.scored);
  await expect(page.getByRole("button", { name: words.cancel.open })).toHaveCount(0);

  const other = await (await browser.newContext()).newPage();
  await bob.signIn(other);
  await other.goto(url);
  await expect(other.getByText(confirmScoreWords.asked.title)).toBeVisible();
  await other.getByRole("link", { name: confirmScoreWords.asked.query }).click();
  await addGames(other, bob, 1);
  await other.getByRole("button", { name: scoreFormWords.save.query }).click();
  await said(other, challengeNotices.words.done.scored);

  await page.goto(url);
  await expect(page.getByText(confirmScoreWords.queried.title(bob.name))).toBeVisible();
  await page.getByRole("button", { name: confirmScoreWords.asked.confirm }).click();
  await said(page, challengeNotices.words.done.confirmed);
  await page.getByRole("link", { name: words.results.back }).click();
  await expect(page.getByRole("list", { name: words.results.title }).getByRole("listitem")).toContainText("3–3");
});

test("a manager lets challenges count, and sees one that did but never a private one", async ({ page, browser }) => {
  test.slow();
  const { id: clubId } = await club("Counting");
  const manager = await clubManager(clubId);
  const [ann, bob] = [
    await clubPlayer(manager, "Ann Asks", undefined, clubId),
    await clubPlayer(manager, "Bob Answers", undefined, clubId),
  ];
  const clubPage = `/manage/clubs/${clubId}`;
  await manager.signIn(page);
  await page.goto(clubPage);
  await page.getByRole("button", { name: words.manage.switchOn }).click();
  await expect(page.getByRole("button", { name: words.manage.switchOff })).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await ann.signIn(other);
  await other.goto("/challenges/new");
  await pick(other, words.form.opponent, bob);
  await other.getByLabel(words.when.date).fill(today());
  await choose(other, words.form.games);
  await choose(other, words.kind.Counts);
  await other.getByRole("button", { name: words.form.send }).click();
  await said(other, challengeNotices.words.done.made);
  for (const url of [new URL(other.url()).pathname, await challenged(ann, bob, clubId)]) await settled(url, ann, bob);

  await page.getByRole("link", { name: words.manage.results }).click();
  const results = page.getByRole("list", { name: words.manage.results }).getByRole("listitem");
  await expect(results).toHaveCount(1);
  await expect(results).toContainText(words.manage.won(ann.name));
  await expectNoSeriousA11yViolations(page);
});
