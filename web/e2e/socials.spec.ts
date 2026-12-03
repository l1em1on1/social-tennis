// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (manager-pages.spec.ts, #234). `test` is e2e/support/chromatic.ts's all the same.
import { expect, test } from "./support/chromatic";
import type { Page, TestInfo } from "@playwright/test";
import { asAdmin, logIn, personaEmail, uniqueName, userIdOf } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { addClubPlayer } from "./support/league";

// Manage lists the whole suite's members: the fixed world's snapshots (manager-pages.spec.ts) are what's reviewed.
test.use({ disableAutoSnapshot: true });

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const club = () => process.env.E2E_CLUB_ID!;

/** No sideways scroll at the 360px phone width (#225). Soft, so one run names every page that is too wide. */
async function expectPhoneWidth(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(overflow, `sideways scroll on ${where} at 360px`).toBeLessThanOrEqual(0);
}

/**
 * A weekday three days from now where the Club is: the Social's first week is then open from its creation, and
 * starts long after the test has finished, so no change to it is refused for a start gone by.
 */
const weekdayAhead = () =>
  new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" });

/** A member added to the suite's Club through the API, as its Admin would: their Player's id. */
async function memberOf(testInfo: TestInfo, base: string): Promise<{ playerId: string; name: string }> {
  const name = uniqueName(testInfo, base);
  const added = (await (
    await asAdmin(`/clubs/${club()}/players`, "POST", { name, email: personaEmail(testInfo, "social-player") })
  ).json()) as { playerId: string; name: string };
  return { playerId: added.playerId, name: added.name };
}

/** From Manage: creates a Social in the first Club, and lands on its page. Returns its id and its first week's date. */
async function createSocial(page: Page, name: string): Promise<{ socialId: string; date: string }> {
  await mainNav(page).getByRole("link", { name: "Manage" }).click();
  await page.getByRole("link", { name: "New social" }).first().click();
  await expect(page.getByRole("heading", { name: "New social", level: 1 })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Day", { exact: true }).selectOption(weekdayAhead());
  await page.getByLabel("Starts", { exact: true }).fill("19:00");
  await page.getByLabel("Ends", { exact: true }).fill("21:00");
  await page.getByLabel("Round (minutes)", { exact: true }).fill("30");
  await page.getByLabel("Courts", { exact: true }).fill("2");
  await page.getByRole("group", { name: "Singles" }).getByText("Allowed").click();
  await page.getByRole("button", { name: "Create social" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "is open for replies now" })).toBeVisible();

  const socialId = /\/manage\/socials\/([0-9a-f-]+)/.exec(page.url())![1];
  const first = page.getByRole("list", { name: "Weeks to come" }).getByRole("link").first();
  await expect(first).toContainText("Open");
  const date = /\/weeks\/(\d{4}-\d{2}-\d{2})$/.exec((await first.getAttribute("href"))!)![1];
  return { socialId, date };
}

/** The names on one part of a week's list, in order. */
const namesIn = (page: Page, part: "Playing" | "Waiting") => page.getByRole("list", { name: part }).getByRole("listitem");

test("a Club's manager makes someone a Social manager, who creates a Social, changes a week, and sorts its list of players and a guest (#15)", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const email = personaEmail(testInfo, "socials-runner");
  const runner = uniqueName(testInfo, "Sue Runner");
  const social = uniqueName(testInfo, "Club Night");
  const guest = uniqueName(testInfo, "Gus Guest");

  // A Club's manager adds them, and makes them a Social manager.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await addClubPlayer(manager, runner, email);
  await manager.getByRole("button", { name: `Role for ${email}` }).click();
  await manager
    .getByRole("dialog", { name: `Role for ${runner}` })
    .getByRole("button", { name: /^Make social manager/ })
    .click();
  await expect(manager.getByRole("list", { name: `Roles of ${email}` })).toContainText("Social manager");
  await managerContext.close();

  // They create a Social from Manage: its first week is open at once.
  await logIn(page, testInfo, email);
  const { socialId, date } = await createSocial(page, social);
  await expectNoSeriousA11yViolations(page);

  // Three members reply In, put on the list through the API as the League specs put Players in Leagues.
  const players = [await memberOf(testInfo, "Ann Early"), await memberOf(testInfo, "Ben Middle"), await memberOf(testInfo, "Cat Late")];
  for (const player of players) {
    await asAdmin(`/socials/${socialId}/sessions/${date}/list/players/${player.playerId}`, "PUT");
  }

  // They change that week: one court, and a note.
  await page.getByRole("list", { name: "Weeks to come" }).getByRole("link").first().click();
  await expect(namesIn(page, "Playing")).toHaveCount(0);
  await expect(page.getByText("Not enough in for a court yet: four make one.")).toBeVisible();
  await page.getByRole("link", { name: "Change this week" }).click();
  await expect(page.getByRole("heading", { name: /^Change /, level: 1 })).toBeVisible();
  // Exact: the week page's "Playing" section is named by a heading that says "courts" too.
  await page.getByLabel("Courts", { exact: true }).fill("1");
  await page.getByLabel("Note for this week (optional)").fill("Court 5 only this week.");
  await page.getByRole("button", { name: "Save this week" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week's changes are saved" })).toBeVisible();
  await expect(page.getByText("Court 5 only this week.")).toBeVisible();

  // They add a guest, then themselves, at the end: one court takes four, so they wait.
  await page.getByLabel("A guest's name").fill(guest);
  await page.getByLabel("Their rating (optional)").fill("4");
  await page.getByRole("button", { name: "Add the guest" }).click();
  await expect(page.getByRole("status").filter({ hasText: `${guest} is on the list, at the end` })).toBeVisible();
  await page.getByLabel("A member").selectOption({ label: runner });
  await page.getByRole("button", { name: "Add to the list" }).click();
  await expect(page.getByRole("status").filter({ hasText: `${runner} is on the list, at the end` })).toBeVisible();
  await expect(namesIn(page, "Playing")).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(`${guest}.*Guest.*Rating 4`)]);
  await expect(namesIn(page, "Waiting")).toHaveText([new RegExp(runner)]);
  await expectNoSeriousA11yViolations(page);
  await expectPhoneWidth(page, "a week's page");

  // They move themselves up into a place: it shows at once, and is saved.
  await page.getByRole("button", { name: `Move ${runner} up` }).click();
  await expect(namesIn(page, "Playing").nth(3)).toContainText(runner);
  await expect(page.getByRole("button", { name: `Move ${runner} up` })).toBeFocused();
  await expect(page.getByRole("list", { name: "Playing" })).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expect(namesIn(page, "Playing")).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(runner)]);
  await expect(namesIn(page, "Waiting")).toHaveText([new RegExp(guest)]);

  // A list changed under them: the move isn't saved, and the page says so with the list as it is.
  await asAdmin(`/socials/${socialId}/sessions/${date}/list/players/${(await memberOf(testInfo, "Dee Sudden")).playerId}`, "PUT");
  await page.getByRole("button", { name: `Move ${guest} up` }).click();
  // Not the router's own announcer, which is an alert too.
  await expect(
    page.getByRole("alert").filter({ hasText: "Things moved while you were sorting the list. Have a look and try again." }),
  ).toBeVisible();
  await expect(namesIn(page, "Waiting")).toHaveText([new RegExp(guest), /Dee Sudden/]);

  // Moving again, with the list as it is now, is saved, and the refusal no longer shows (#15 PR 4a, before review).
  await page.getByRole("button", { name: `Move ${guest} up` }).click();
  await expect(namesIn(page, "Playing").nth(3)).toContainText(guest);
  await expect(page.getByRole("button", { name: `Move ${guest} up` })).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "Things moved" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Move ${guest} up` })).toBeFocused();
  await page.reload();
  await expect(namesIn(page, "Playing")).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(guest)]);
  await expect(namesIn(page, "Waiting")).toHaveText([new RegExp(runner), /Dee Sudden/]);

  // They take the guest off: the next one waiting takes the place.
  await page.getByRole("button", { name: `Take off ${guest}` }).click();
  await page
    .getByRole("dialog", { name: `Take ${guest} off the list?` })
    .getByRole("button", { name: "Take off the list" })
    .click();
  await expect(page.getByRole("status").filter({ hasText: `${guest} is off the list` })).toBeVisible();
  await expect(namesIn(page, "Playing")).toHaveText([/Ann Early/, /Ben Middle/, /Cat Late/, new RegExp(runner)]);
  await expect(namesIn(page, "Waiting")).toHaveText([/Dee Sudden/]);

  // Manage keeps to a phone's width, with the Social on it.
  await mainNav(page).getByRole("link", { name: "Manage" }).click();
  await expect(page.getByRole("link", { name: social })).toBeVisible();
  await expectPhoneWidth(page, "Manage");
});

test("a Club's manager changes a Social, gives it to a Social manager who opens a week early, cancels it and brings it back, then takes it back and ends it (#15)", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const email = personaEmail(testInfo, "socials-given");
  const runner = uniqueName(testInfo, "Gil Given");
  const social = uniqueName(testInfo, "Sunday Social");
  await asAdmin(`/clubs/${club()}/players`, "POST", { name: runner, email });
  await logIn(page, testInfo, email);
  await asAdmin(`/clubs/${club()}/social-managers/${await userIdOf(email)}`, "PUT");

  // The Club's manager creates a Social, which only the Club's managers run, then gives it to them.
  const managerContext = await browser.newContext();
  const manager = await managerContext.newPage();
  await logIn(manager, testInfo, personaEmail(testInfo, "manager"));
  await createSocial(manager, social);
  await expect(manager.getByText("Run by the club's managers.")).toBeVisible();
  // They change its settings: every week to come follows.
  await manager.getByRole("link", { name: "Change the settings" }).click();
  await expect(manager.getByRole("heading", { name: `Change ${social}`, level: 1 })).toBeVisible();
  await expect(manager.getByLabel("Day", { exact: true })).toHaveCount(0);
  await manager.getByLabel("Courts", { exact: true }).fill("3");
  await manager.getByRole("button", { name: "Save the settings" }).click();
  await expect(manager.getByRole("status").filter({ hasText: "The weeks still to come follow the new settings" })).toBeVisible();
  await expect(manager.getByRole("list", { name: "Weeks to come" }).getByRole("link").first()).toContainText("3 courts");

  // Their role is taken meanwhile: giving it to them is refused, and the page says why.
  const runnerId = await userIdOf(email);
  await asAdmin(`/clubs/${club()}/social-managers/${runnerId}`, "DELETE");
  await manager.getByLabel("Give this social to").selectOption({ label: `${runner} (${email})` });
  await manager.getByRole("button", { name: "Give them the social" }).click();
  const refused = manager.getByRole("alert").filter({ hasText: "They aren't a social manager here any more" });
  await expect(refused).toBeVisible();
  // Once they have it again, giving it works, and the refusal no longer shows (#331 review round 1).
  await asAdmin(`/clubs/${club()}/social-managers/${runnerId}`, "PUT");
  await manager.reload();
  await manager.getByLabel("Give this social to").selectOption({ label: `${runner} (${email})` });
  await manager.getByRole("button", { name: "Give them the social" }).click();
  await expect(manager.getByRole("list", { name: `Managers of ${social}` })).toContainText(runner);
  await expect(refused).toHaveCount(0);
  const managers = manager.getByRole("list", { name: `Managers of ${social}` });
  await expect(managers).toContainText(runner);

  // They run it now: its second week, not open yet, they open early, cancel and bring back.
  await page.reload();
  await mainNav(page).getByRole("link", { name: "Manage" }).click();
  await page.getByRole("link", { name: social }).click();
  const second = page.getByRole("list", { name: "Weeks to come" }).getByRole("link").nth(1);
  await expect(second).toContainText("Not open yet");
  await second.click();
  await page.getByRole("button", { name: "Open it early" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week is open for replies now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Add to the list" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel this week" }).click();
  await page.getByRole("dialog", { name: "Cancel this week?" }).getByRole("button", { name: "Cancel the week" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week is off" })).toBeVisible();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This week is back on, list and all." })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // The Club's manager takes it back: it's off their Manage.
  await manager.getByRole("button", { name: `Take ${social} back from ${runner}` }).click();
  await expect(managers).toHaveCount(0);
  await mainNav(page).getByRole("link", { name: "Manage" }).click();
  await expect(page.getByRole("link", { name: social })).toHaveCount(0);

  // Then they end it: the weeks to come go, and nothing about it changes now.
  await manager.getByRole("button", { name: "End the social" }).click();
  const ending = manager.getByRole("dialog", { name: `End ${social}?` });
  await expect(ending).toContainText("There's no undoing it.");
  await expectNoSeriousA11yViolations(manager);
  await ending.getByRole("button", { name: `End ${social}` }).click();
  await expect(manager.getByRole("status").filter({ hasText: `${social} has ended` })).toBeVisible();
  await expect(manager.getByRole("link", { name: "Change the settings" })).toHaveCount(0);
  await expect(manager.getByRole("list", { name: "Weeks to come" })).toHaveCount(0);
  await managerContext.close();
});
