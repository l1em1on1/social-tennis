// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (screens.spec.ts, #234), and the stories show the partner sheet.
import { expect, test } from "./support/chromatic";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer, createLeague } from "./support/league";

test("a Manager says a doubles partner leaves at the close, the Player reads it, then the Manager names the new partner (#21 part 4)", async ({
  page,
  browser,
}, testInfo) => {
  // Two sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const league = uniqueName(testInfo, "Swap Ladder");
  const [ann, bob, cat, dan, gus] = ["Ann Swap", "Bob Swap", "Cat Swap", "Dan Swap", "Gus Swap"].map((name) => ({
    name: uniqueName(testInfo, name),
    email: personaEmail(testInfo, `swap-${name.slice(0, 3).toLowerCase()}`),
  }));

  // Ann & Bob and Cat & Dan on the ladder; Gus is in the Club but not the League. Subs are allowed.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of [ann, bob, cat, dan, gus]) await addClubPlayer(manager, name, email);
  // Its Stage runs a year, so its deadline is far off, and another Stage follows it.
  await createLeague(manager, league, "DoublesMix", { starts: "2026-11-01", ends: "2030-12-31", stageMonths: 12 });
  const leagueUrl = manager.url();
  for (const { name, email } of [ann, bob, cat, dan]) {
    await manager.getByLabel("Player", { exact: true }).selectOption({ label: `${name} (${email})` });
    await manager.getByRole("button", { name: "Add to league" }).click();
    await expect(manager.getByRole("list", { name: "Players in the league" })).toContainText(name);
  }
  for (const [first, second] of [
    [ann.name, bob.name],
    [cat.name, dan.name],
  ]) {
    await manager.getByLabel("First player").selectOption({ label: first });
    await manager.getByLabel("Second player").selectOption({ label: second });
    await manager.getByRole("button", { name: "Pair as a team" }).click();
    await expect(manager.getByRole("list", { name: "Teams in the league" })).toContainText(`${first} & ${second}`);
  }
  await manager.getByRole("link", { name: "Start the league" }).click();
  await manager.getByRole("button", { name: "Confirm and start" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "has started" })).toBeVisible();

  // Bob leaves at the close: the Team plays on with subs until then.
  const teamName = `${ann.name} & ${bob.name}`;
  await manager.getByRole("button", { name: `Partner: change ${teamName}'s partner` }).click();
  const sheet = manager.getByRole("dialog", { name: `Change ${teamName}'s partner?` });
  await sheet.getByRole("radio", { name: bob.name }).check();
  await sheet.getByRole("radio", { name: /At the close/ }).check();
  await expectNoSeriousA11yViolations(manager);
  await sheet.getByRole("button", { name: `Save: ${bob.name} leaves at the close` }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Got it! They play on, with subs when they need them." })).toBeVisible();
  await expect(manager.getByRole("list", { name: "Teams in the league" })).toContainText(`${bob.name} leaves at the close`);
  const waiting = manager.getByRole("list", { name: "Partners leaving at the close" });
  await expect(waiting).toContainText(`${bob.name} leaves ${teamName}`);

  // Bob reads it on his Leagues page; only a manager can take it back.
  await logIn(page, testInfo, bob.email);
  await page.goto("/leagues");
  const bobsLeague = page.getByRole("region", { name: league });
  await expect(bobsLeague).toContainText("Leaving at the close");
  await expect(bobsLeague).toContainText(`You leave this league when Stage 1 closes. Until then, you and ${ann.name} play on`);

  // The Manager names Gus, who takes Bob's place now.
  await manager.goto(leagueUrl);
  await waiting.getByRole("button", { name: "Name the new partner" }).click();
  const naming = manager.getByRole("dialog", { name: `Who takes ${bob.name}'s place?` });
  await naming.getByLabel("New partner").selectOption({ label: `${gus.name} · ${gus.email}` });
  await naming.getByRole("button", { name: "Swap in the new partner" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Done! The new partner's in" })).toBeVisible();
  await expect(manager.getByRole("list", { name: "Teams in the league" })).toContainText(`${ann.name} & ${gus.name}`);
  await expect(manager.getByRole("list", { name: "Players in the league" })).not.toContainText(bob.name);
  await expect(manager.getByRole("list", { name: "Partners leaving at the close" })).toHaveCount(0);

  // Bob has left the League.
  await page.goto("/leagues");
  await expect(page.getByRole("region", { name: league })).not.toContainText("Leaving at the close");
  await managerContext.close();
});
