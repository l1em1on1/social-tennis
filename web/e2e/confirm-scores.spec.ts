import { expect, test } from "./support/chromatic";
import type { Locator, Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./support/axe";
import type { components } from "@/lib/api/schema";
import { startedLeague, today } from "./support/scenarios";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";

const status = (page: Page, text: string): Locator => page.getByRole("status").filter({ hasText: text });

test("a League asks the other side to confirm: they query the score, and the side that entered it accepts theirs", async ({
  page,
  browser,
}) => {
  test.slow();
  const league = await startedLeague({ name: "Confirm Ladder", players: ["Una Confirm", "Vic Confirm"] });
  const [una, vic] = league.players;
  const [game] = league.games;
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await league.manager.signIn(manager);

  await manager.goto(league.managePage);
  await manager.getByRole("switch", { name: "The other side confirms each score" }).click();
  await expect(status(manager, "the other side is asked to confirm each score")).toBeVisible();

  const entered = await (
    await una.api()
  ).POST("/games/{gameId}/players/{playerId}/score", {
    params: { path: { gameId: game.id, playerId: una.playerId } },
    body: { playedOn: today(), sets: [{ first: 6, second: 3, firstTiebreak: null, secondTiebreak: null }], retirementWinner: null },
  });
  expect(entered.response.status).toBe(204);

  await vic.signIn(page);
  await page.goto("/");
  await page.getByRole("list", { name: "Scores to confirm" }).getByRole("link").click();
  await expect(page.getByRole("region", { name: "Confirm the score" })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: "No, I have a different score" }).click();
  await expect(page.getByRole("heading", { name: scorePageWords.heading.query })).toBeVisible();
  await page.getByRole("button", { name: "One more" }).nth(1).click();
  await page.getByLabel(scoreFormWords.note).fill("It was closer than that");
  await page.getByRole("button", { name: scoreFormWords.save.query }).click();
  await expect(status(page, "The other side can see your score now")).toBeVisible();

  // It's on the manager's list, and holds up the close.
  await manager.goto(league.managePage);
  await expect(manager.getByRole("list", { name: "Scores the two sides don't agree on" }).getByRole("link")).toHaveCount(1);
  await manager.goto(league.closePage);
  await expect(manager.getByRole("list", { name: "Scores not agreed" }).getByRole("link")).toHaveCount(1);

  const unaContext = await browser.newContext();
  const unaPage = await unaContext.newPage();
  await una.signIn(unaPage);
  await unaPage.goto(`/games/${game.id}`);
  const queried = unaPage.getByRole("region", { name: "Score queried" });
  await expect(queried).toContainText("6–4");
  await expect(queried).toContainText("It was closer than that");
  await expectNoSeriousA11yViolations(unaPage);
  await queried.getByRole("button", { name: "Accept their score" }).click();
  await expect(status(unaPage, "that settles it")).toBeVisible();
  await expect(unaPage.getByRole("region", { name: "History" })).toContainText("accepted the other side's score");

  await unaContext.close();
  await managerContext.close();
});

test("a Manager settles a queried score by keeping it", async ({ page }) => {
  const league = await startedLeague({ name: "Settle Ladder", players: ["Una Settle", "Vic Settle"] });
  const [una, vic] = league.players;
  const [game] = league.games;
  const set = (second: number): components["schemas"]["ScoreSet"][] => [{ first: 6, second, firstTiebreak: null, secondTiebreak: null }];
  const asManager = await league.manager.api();
  await asManager.PUT("/leagues/{leagueId}/confirm-scores", { params: { path: { leagueId: league.id } }, body: { confirm: true } });
  await (
    await una.api()
  ).POST("/games/{gameId}/players/{playerId}/score", {
    params: { path: { gameId: game.id, playerId: una.playerId } },
    body: { playedOn: today(), sets: set(3), retirementWinner: null },
  });
  const { data } = await asManager.GET("/games/{gameId}", { params: { path: { gameId: game.id } } });
  await (
    await vic.api()
  ).PUT("/games/{gameId}/players/{playerId}/score/query", {
    params: { path: { gameId: game.id, playerId: vic.playerId } },
    body: { playedOn: today(), sets: set(4), retirementWinner: null, note: null, version: data!.score!.confirmation!.version },
  });

  await league.manager.signIn(page);
  await page.goto(`/games/${game.id}`);
  await page.getByRole("link", { name: "Settle the score (manager)" }).click();
  await expect(page.getByText(scoreFormWords.about.keep)).toBeVisible();
  await page.getByRole("button", { name: scoreFormWords.save.keep }).click();

  await expect(page.getByRole("region", { name: "Score", exact: true })).toContainText("Una Settle");
  await expect(status(page, "The score stays as it was, and that settles it")).toBeVisible();
  await expect(page.getByText("✓ Settled by a manager.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Score queried" })).toHaveCount(0);
});

test("an answer sent over a newer one from the same side is refused, and shows the newer one", async ({ page }) => {
  const league = await startedLeague({ name: "Newer Ladder", players: ["Una Newer", "Vic Newer"] });
  const [una, vic] = league.players;
  const [game] = league.games;
  const set = (second: number): components["schemas"]["ScoreSet"][] => [{ first: 6, second, firstTiebreak: null, secondTiebreak: null }];
  const asManager = await league.manager.api();
  await asManager.PUT("/leagues/{leagueId}/confirm-scores", { params: { path: { leagueId: league.id } }, body: { confirm: true } });
  await (
    await una.api()
  ).POST("/games/{gameId}/players/{playerId}/score", {
    params: { path: { gameId: game.id, playerId: una.playerId } },
    body: { playedOn: today(), sets: set(3), retirementWinner: null },
  });
  await vic.signIn(page);
  await page.goto(`/games/${game.id}`);
  await page.getByRole("link", { name: "No, I have a different score" }).click();
  const fromAnotherPhone = async (second: number): Promise<void> => {
    const { data } = await asManager.GET("/games/{gameId}", { params: { path: { gameId: game.id } } });
    const newer = await (
      await vic.api()
    ).PUT("/games/{gameId}/players/{playerId}/score/query", {
      params: { path: { gameId: game.id, playerId: vic.playerId } },
      body: { playedOn: today(), sets: set(second), retirementWinner: null, note: null, version: data!.score!.confirmation!.version },
    });
    expect(newer.response.status).toBe(204);
  };

  // Twice: the second time the page's address is the same, so only the form can tell there's a newer answer.
  for (const second of [1, 0]) {
    await page.getByRole("button", { name: "One more" }).nth(1).click();
    await fromAnotherPhone(second);
    await page.getByRole("button", { name: scoreFormWords.save.query }).click();
    await expect(page.getByText(scoreFormWords.changed.what)).toBeVisible();
    await expect(page.getByLabel(scoreFormWords.soFar)).toContainText(`6–${second}`);
  }
});
