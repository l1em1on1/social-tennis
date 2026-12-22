import { expect, test } from "./support/chromatic";
import { clubManager, clubPlayer, startedLeague, unstartedLeague } from "./support/scenarios";
import { openMember } from "./support/members";

test.use({ javaScriptEnabled: false });

test("ask to join with the selected partner", async ({ page }) => {
  const league = await unstartedLeague({ type: "DoublesMix", players: ["Eve Asks", "Fin Named"], in: 0 });
  const [eve, fin] = league.players;
  await eve.signIn(page);
  await page.goto("/leagues");
  const card = page.getByRole("region", { name: league.name, exact: true });
  await card.getByLabel("Partner (optional)").selectOption({ label: fin.name });
  await card.getByRole("button", { name: `Ask to join ${league.name}` }).click();
  await expect(card).toContainText(`You asked with ${fin.name}`);
});

test("defer a partner change without naming a replacement", async ({ page }) => {
  const league = await startedLeague({ type: "DoublesMix", players: ["Ann Later", "Bob Later", "Cat Later", "Dan Later"] });
  const [ann, bob] = league.players;
  await league.manager.signIn(page);
  await page.goto(league.managePage);
  const trigger = page.locator("summary").and(page.getByLabel(`Partner: change ${ann.name} & ${bob.name}'s partner`));
  await expect(trigger).toHaveText("Partner");
  await trigger.click();
  const sheet = page.locator("details[open]").filter({ has: trigger });
  await sheet.getByRole("radio", { name: bob.name }).check();
  await sheet.getByRole("radio", { name: /At the close/ }).check();
  await sheet.getByRole("button", { name: "Save partner change" }).click();
  await expect(page.getByRole("list", { name: "Teams in the league" })).toContainText(`${bob.name} leaves at the close`);
});

test("save a score with number fields", async ({ page }) => {
  const league = await startedLeague({ players: ["Una Games", "Vic Games"] });
  const [una, vic] = league.players;
  await una.signIn(page);
  await page.goto(`/games/${league.games[0].id}/score`);
  await page.getByLabel(`Set, ${una.name}`, { exact: true }).fill("6");
  await page.getByLabel(`Set, ${vic.name}`, { exact: true }).fill("3");
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("region", { name: "Score" })).toContainText(`${una.name} won`);
});

test("resolve a tie and add the waiting team", async ({ page }) => {
  const league = await startedLeague({
    players: ["Abe Tie", "Bo Tie", "Cat Tie", "Di Tie", "Ed Tie"],
    divisions: [2, 2],
    leftOut: 1,
    settled: { recorded: 1, notPlayed: 1 },
  });
  const [, , , di, ed] = league.players;
  await league.manager.signIn(page);
  await page.goto(league.closePage);
  const first = page.getByLabel("Place 1 in Division 2");
  const second = page.getByLabel("Place 2 in Division 2");
  await expect(page.getByRole("list", { name: "Division 2 order" })).toContainText("▲");
  const a = await first.inputValue();
  await first.selectOption(await second.inputValue());
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await expect(page.getByText("Choose each tied Team once in its Division.")).toBeVisible();
  await page.goto(league.closePage);
  await first.selectOption(await second.inputValue());
  await second.selectOption(a);
  await page.getByRole("checkbox", { name: ed.name }).check();
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await page.getByRole("link", { name: "See the ladder" }).click();
  await expect(page.getByRole("table", { name: "Division 1 standings" })).toContainText(di.name);
  await expect(page.getByRole("table", { name: "Division 2 standings" })).toContainText(ed.name);
});

test("give a waiting team a withdrawn team's place", async ({ page }) => {
  const league = await startedLeague({
    players: ["Abe Place", "Bo Place", "Cy Place", "Dee Place"],
    leftOut: 1,
    withdrawn: 1,
    settled: { notPlayed: 3 },
  });
  const [, , cy, dee] = league.players;
  await league.manager.signIn(page);
  await page.goto(league.closePage);
  await page.getByLabel(`${cy.name}'s place`).selectOption({ label: dee.name });
  await page.getByRole("button", { name: "Close Stage 1 and open Stage 2" }).click();
  await page.getByRole("link", { name: "See the ladder" }).click();
  await expect(page.getByRole("table", { name: "Division 1 standings" })).toContainText(dee.name);
});

test("switch the acting player", async ({ page }) => {
  const manager = await clubManager();
  const one = await clubPlayer(manager, "Jo Switch");
  const two = await clubPlayer(manager, "Vic Switch", one.email);
  await one.signIn(page);
  await page.goto("/profiles");
  await page.locator("summary").filter({ hasText: "switch player" }).click();
  await page.getByRole("button", { name: two.name, exact: true }).click();
  await expect(page.getByTestId("acting-player")).toHaveText(two.name);
});

test("set a member's level", async ({ page }) => {
  const manager = await clubManager();
  const member = await clubPlayer(manager, "Pat Level");
  await manager.signIn(page);
  await openMember(page, member.name);
  await page.getByRole("link", { name: `Level for ${member.name}` }).click();
  const level = page.locator("details[open]").filter({ hasText: `Level for ${member.name}` });
  await level.getByLabel("Level", { exact: true }).selectOption("4");
  await level.getByRole("button", { name: /Save/ }).click();
  await expect(page.getByRole("status").filter({ hasText: `${member.name}'s level is saved` })).toBeVisible();
});

test("save two sets including a tiebreak and leave the third unused", async ({ page }) => {
  const league = await startedLeague({ players: ["Una Tie", "Vic Tie"], setsPerGame: 3 });
  const [una, vic] = league.players;
  await una.signIn(page);
  await page.goto(`/games/${league.games[0].id}/score`);
  for (const [label, a, b] of [
    ["Set 1", "6", "5"],
    ["Set 1 tiebreak", "7", "3"],
    ["Set 2", "6", "2"],
  ]) {
    await page.getByLabel(`${label}, ${una.name}`, { exact: true }).fill(a);
    await page.getByLabel(`${label}, ${vic.name}`, { exact: true }).fill(b);
  }
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("region", { name: "Score" })).toContainText(`${una.name} won`);
});

test("save a retirement", async ({ page }) => {
  const league = await startedLeague({ players: ["Una Stops", "Vic Stops"] });
  const [una, vic] = league.players;
  await una.signIn(page);
  await page.goto(`/games/${league.games[0].id}/score`);
  await page.getByLabel(`Set, ${una.name}`, { exact: true }).fill("2");
  await page.getByLabel("Winner if the game stopped early").selectOption({ label: vic.name });
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("region", { name: "Score" })).toContainText(`${vic.name} won`);
});

test("grant a role and remove another member", async ({ page }) => {
  const manager = await clubManager();
  const member = await clubPlayer(manager, "Pat Role");
  const other = await clubPlayer(manager, "Lee Leaving");
  await manager.signIn(page);
  await openMember(page, member.name);
  await page.getByRole("link", { name: `Role for ${member.email}` }).click();
  await page.getByRole("button", { name: /^Make league manager/ }).click();
  await openMember(page, member.name);
  await expect(page.getByText("League manager", { exact: true })).toBeVisible();
  await openMember(page, other.name);
  await page.getByRole("link", { name: `Remove ${other.name}` }).click();
  await page.getByRole("button", { name: "Remove from club" }).click();
  await openMember(page, other.name);
  await expect(page.getByRole("status")).toContainText(`No one matches “${other.name}”.`);
});
