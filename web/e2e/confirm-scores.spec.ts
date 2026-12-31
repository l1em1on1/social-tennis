import { ladderWords } from "@/words/ladder";
import { leagueManagerWords } from "@/words/league-management";
import { stageCloseWords } from "@/words/stage-close";
import { gameListWords } from "@/words/game-lists";
import { expect, test } from "./support/chromatic";
import type { Locator, Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./support/axe";
import type { components } from "@/lib/api/schema";
import { startedLeague, today } from "./support/scenarios";
import { scoreFormWords, scorePageWords } from "@/words/score-entry";
import { confirmScoreWords, gameWords, resultWords, scoreHistoryWords, scoreNotices } from "@/words/game";
import { stepperWords } from "@/words/controls";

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
  await manager.getByRole("switch", { name: ladderWords.confirm }).click();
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
  await page.getByRole("list", { name: gameListWords.confirm.label }).getByRole("link").click();
  await expect(page.getByRole("region", { name: confirmScoreWords.asked.label })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: confirmScoreWords.asked.query }).click();
  await expect(page.getByRole("heading", { name: scorePageWords.heading.query })).toBeVisible();
  await page.getByRole("button", { name: stepperWords.more }).nth(1).click();
  await page.getByLabel(scoreFormWords.note).fill("It was closer than that");
  await page.getByRole("button", { name: scoreFormWords.save.query }).click();
  await expect(status(page, scoreNotices.words.done.query)).toBeVisible();

  // It's on the manager's list, and holds up the close.
  await manager.goto(league.managePage);
  await expect(manager.getByRole("list", { name: leagueManagerWords.disputed }).getByRole("link")).toHaveCount(1);
  await manager.goto(league.closePage);
  await expect(manager.getByRole("list", { name: stageCloseWords.disputed }).getByRole("link")).toHaveCount(1);

  const unaContext = await browser.newContext();
  const unaPage = await unaContext.newPage();
  await una.signIn(unaPage);
  await unaPage.goto(`/games/${game.id}`);
  const queried = unaPage.getByRole("region", { name: confirmScoreWords.queried.label });
  await expect(queried).toContainText("6–4");
  await expect(queried).toContainText("It was closer than that");
  await expectNoSeriousA11yViolations(unaPage);
  await queried.getByRole("button", { name: confirmScoreWords.queried.accept }).click();
  await expect(status(unaPage, scoreNotices.words.done.accept)).toBeVisible();
  await expect(unaPage.getByRole("region", { name: gameWords.history.title })).toContainText(scoreHistoryWords.did.Accepted);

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
  await page.getByRole("link", { name: resultWords.score.settle }).click();
  await expect(page.getByText(scoreFormWords.about.keep)).toBeVisible();
  await page.getByRole("button", { name: scoreFormWords.save.keep }).click();

  await expect(page.getByRole("region", { name: resultWords.score.title, exact: true })).toContainText("Una Settle");
  await expect(status(page, scoreNotices.words.done.keep)).toBeVisible();
  await expect(page.getByText(confirmScoreWords.settled)).toBeVisible();
  await expect(page.getByRole("region", { name: confirmScoreWords.queried.label })).toHaveCount(0);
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
  await page.getByRole("link", { name: confirmScoreWords.asked.query }).click();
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
    await page.getByRole("button", { name: stepperWords.more }).nth(1).click();
    await fromAnotherPhone(second);
    await page.getByRole("button", { name: scoreFormWords.save.query }).click();
    await expect(page.getByText(scoreFormWords.changed.what)).toBeVisible();
    await expect(page.getByLabel(scoreFormWords.soFar)).toContainText(`6–${second}`);
  }
});
