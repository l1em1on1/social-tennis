// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (screens.spec.ts), and the stories show the partner sheet.
import { expect, test } from "./support/chromatic";
import type { Browser, BrowserContext, Page, TestInfo } from "@playwright/test";
import { logIn, personaEmail, uniqueName } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer, createLeague } from "./support/league";
import { datesFor } from "./support/scenarios";

/** At the projects' 360px phone width (playwright.config.ts), nothing makes the page scroll sideways. */
async function fitsAPhone(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

/** A login and its Player's name, as this spec signs them in and picks them. */
interface Someone {
  name: string;
  email: string;
}

/** What a test here starts from. */
interface StartedDoubles {
  league: string;
  ann: Someone;
  bob: Someone;
  cat: Someone;
  dan: Someone;
  /** In the Club, and not in the League. */
  gus: Someone;
  manager: Page;
  managerContext: BrowserContext;
  leagueUrl: string;
}

/**
 * A started mixed doubles League: Ann & Bob over Cat & Dan in one Division, playing each other once, and Gus in the
 * Club but not the League. Its Stage runs a year, so its deadline is far off, and another Stage follows it. Subs are
 * allowed.
 */
async function startedDoubles(browser: Browser, testInfo: TestInfo, label: string): Promise<StartedDoubles> {
  const league = uniqueName(testInfo, label);
  const [ann, bob, cat, dan, gus] = ["Ann", "Bob", "Cat", "Dan", "Gus"].map((first) => ({
    name: uniqueName(testInfo, `${first} ${label}`),
    email: personaEmail(testInfo, `${label.slice(0, 4).toLowerCase()}-${first.toLowerCase()}`),
  }));
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  for (const { name, email } of [ann, bob, cat, dan, gus]) await addClubPlayer(manager, name, email);
  await createLeague(manager, league, "DoublesMix", datesFor("under way"));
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
  return { league, ann, bob, cat, dan, gus, manager, managerContext, leagueUrl };
}

test("a Manager says a doubles partner leaves at the close, the Player reads it, then the Manager names the new partner", async ({
  page,
  browser,
}, testInfo) => {
  // Two sign-ins and many round trips: over the default timeout on a busy real-API run.
  test.slow();
  const { league, ann, bob, gus, manager, managerContext, leagueUrl } = await startedDoubles(browser, testInfo, "Swap");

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
  await naming.getByLabel("New partner", { exact: true }).selectOption({ label: `${gus.name} · ${gus.email}` });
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

test("a Manager keeps a Team whose Player asked to leave, the ladder keeps the Game they played, and the close screen takes a leaving back", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const { league, ann, bob, cat, dan, gus, manager, managerContext, leagueUrl } = await startedDoubles(browser, testInfo, "Keep");
  const annBob = `${ann.name} & ${bob.name}`;
  const catDan = `${cat.name} & ${dan.name}`;
  const ladderUrl = leagueUrl.replace("/manage/leagues/", "/leagues/");

  // Ann & Bob beat Cat & Dan, 6–0, recorded by the Manager.
  await manager.goto(ladderUrl);
  await manager
    .getByRole("list", { name: "Division 1 Games" })
    .getByRole("link", { name: new RegExp(`^${annBob} v ${catDan}`) })
    .click();
  await manager.getByRole("link", { name: "Record the score (manager)" }).click();
  const more = manager.getByRole("group", { name: `Set, ${annBob}` }).getByRole("button", { name: "One more" });
  for (let i = 0; i < 6; i++) await more.click();
  await manager.getByRole("button", { name: "Save score" }).click();
  await expect(manager.getByRole("region", { name: "Score" })).toContainText("recorded by");

  // Bob asks to leave; the Manager keeps the Team with Gus instead.
  await logIn(page, testInfo, bob.email);
  await page.goto("/leagues");
  await page.getByRole("region", { name: league }).getByRole("button", { name: "Ask to leave" }).click();
  await page.getByRole("button", { name: `Ask to leave ${league}` }).click();
  await expect(page.getByRole("region", { name: league }).getByText("Asked to leave")).toBeVisible();
  await manager.goto(leagueUrl);
  // Approve, Decline and Keep the team on one request.
  await fitsAPhone(manager);
  await manager.getByRole("button", { name: "Keep the team, new partner" }).click();
  const keep = manager.getByRole("dialog", { name: `Change ${annBob}'s partner?` });
  // It's Bob's request, so it's Bob who leaves.
  await expect(keep.getByRole("group", { name: /Who's leaving/ })).toHaveCount(0);
  await keep.getByLabel("New partner", { exact: true }).selectOption({ label: `${gus.name} · ${gus.email}` });
  await keep.getByRole("button", { name: "Swap in the new partner" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "Done! The new partner's in" })).toBeVisible();
  await expect(manager.getByRole("button", { name: "Keep the team, new partner" })).toHaveCount(0);

  // The ladder: the Team is Ann & Gus now, and the Game played still says Ann & Bob.
  await manager.goto(ladderUrl);
  await expect(manager.getByRole("list", { name: "Division 1 Games" })).toContainText(`${annBob} v ${catDan}`);
  await expect(manager.getByRole("list", { name: "Ladder" })).toContainText(`${ann.name} & ${gus.name}`);

  // Dan leaves at the close; on the close screen the Manager takes it back, and the close form follows.
  await manager.goto(leagueUrl);
  await manager.getByRole("button", { name: `Partner: change ${catDan}'s partner` }).click();
  const change = manager.getByRole("dialog", { name: `Change ${catDan}'s partner?` });
  await change.getByRole("radio", { name: dan.name }).check();
  await change.getByRole("radio", { name: /At the close/ }).check();
  await change.getByRole("button", { name: `Save: ${dan.name} leaves at the close` }).click();
  await expect(manager.getByRole("list", { name: "Partners leaving at the close" })).toContainText(`${dan.name} leaves ${catDan}`);
  // The Team's row with its badges and buttons.
  await fitsAPhone(manager);
  await manager.getByRole("link", { name: "Close Stage 1" }).click();
  const leaving = manager.getByRole("region", { name: "Partners leaving" });
  await expect(leaving).toContainText(`${dan.name} leaves ${catDan}`);
  await expect(manager.getByRole("button", { name: /^Close Stage 1/ })).toHaveCount(0);
  await expectNoSeriousA11yViolations(manager);
  await leaving.getByRole("button", { name: "Name the new partner" }).click();
  await manager
    .getByRole("dialog", { name: `Who takes ${dan.name}'s place?` })
    .getByRole("button", { name: `Take it back: ${dan.name} stays` })
    .click();
  await expect(manager.getByRole("status").filter({ hasText: "Done! They stay" })).toBeVisible();
  await expect(manager.getByRole("heading", { name: "Close Stage 1", level: 1 })).toBeVisible();
  await expect(manager.getByRole("region", { name: "Partners leaving" })).toHaveCount(0);
  await expect(manager.getByRole("button", { name: /^Close Stage 1/ })).toBeVisible();
  await managerContext.close();
});
