// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (screens.spec.ts). `test` is e2e/support/chromatic.ts's all the same.
import { expect, test } from "./support/chromatic";
import type { Page, Locator } from "@playwright/test";
import { api } from "./support/api";
import { addAnotherPlayer, addFirstPlayer, logIn, personaEmail } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { expectButtonsApart } from "./support/spacing";

/** The app's main navigation. */
const mainNav = (page: Page): Locator => page.getByRole("navigation", { name: "Main" });

test("the shell fits a 360px screen with 44px tap targets", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager-admin"));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "horizontal scroll at 360px").toBeLessThanOrEqual(0);

  // Six, the most anyone has.
  const links = mainNav(page).getByRole("link");
  await expect(links).toHaveCount(6);
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  // The header, with a long first name: the app's name and the bell keep their room, and the Player's name gives way.
  await addFirstPlayer(page, "Bartholomew-Alexander Smith");
  const widened = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(widened, "horizontal scroll at 360px, with a Player").toBeLessThanOrEqual(0);
  const bell = (await page.getByRole("banner").getByRole("link", { name: "Notifications" }).boundingBox())!;
  const acting = (await page.getByTestId("acting-player").boundingBox())!;
  expect(bell.width).toBeGreaterThanOrEqual(44);
  expect(bell.height).toBeGreaterThanOrEqual(44);
  expect(acting.x).toBeGreaterThanOrEqual(bell.x + bell.width);
  expect(acting.width, "the Player's name").toBeGreaterThanOrEqual(48);

  // With a second Player it's a button, and "Playing as" still has its one line.
  await mainNav(page).getByRole("link", { name: "Profiles" }).click();
  await addAnotherPlayer(page, "Sam Smith");
  const words = page.getByRole("banner").getByText("Playing as");
  expect((await words.boundingBox())!.height, "one line of small text").toBeLessThanOrEqual(20);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test.describe("on a desktop screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("the navigation is a top bar in the header, with 44px targets and nothing wider than the screen", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "manager-admin"));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "horizontal scroll at 1280px").toBeLessThanOrEqual(0);

    // In the header, at the top: no bar of tabs at the bottom.
    const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText(["Home", "Leagues", "Socials", "Profiles", "Manage", "Admin"]);
    const header = (await page.getByRole("banner").boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    expect(navBox.y + navBox.height).toBeLessThanOrEqual(header.y + header.height);
    for (const link of await nav.getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    // The content uses the width: wider than a phone's column.
    expect((await page.getByRole("main").boundingBox())!.width).toBeGreaterThan(700);
    await expectNoSeriousA11yViolations(page);
  });
});

test.describe("at the narrow end of lg, where the labels show", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("the header fits six labelled entries and a Player with a long name", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "manager-admin"));
    await addFirstPlayer(page, "Bartholomew Featherstonehaugh");

    const nav = mainNav(page);
    await expect(nav.getByRole("link")).toHaveText(["Home", "Leagues", "Socials", "Profiles", "Manage", "Admin"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "horizontal scroll at 1024px").toBeLessThanOrEqual(0);
    // Each label shows, on one line, and the Player's name keeps room to be read.
    for (const link of await nav.getByRole("link").all()) {
      expect((await link.boundingBox())!.height).toBeLessThanOrEqual(48);
    }
    expect((await page.getByTestId("acting-player").boundingBox())!.width, "the Player's name").toBeGreaterThanOrEqual(80);
  });
});

test.describe("at the narrow end of md, a tablet held upright", () => {
  test.use({ viewport: { width: 768, height: 1024 }, isMobile: false, hasTouch: false });

  test("the header fits six entries and two Players with a long name", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "manager-admin"));
    await addFirstPlayer(page, "Bartholomew Featherstonehaugh");
    await mainNav(page).getByRole("link", { name: "Profiles" }).click();
    await addAnotherPlayer(page, "Bartholomew Featherstonehaugh Junior");
    await mainNav(page).getByRole("link", { name: "Home" }).click();
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();

    // Icons only here, each still named by its label.
    await expect(mainNav(page).getByRole("link")).toHaveText(["Home", "Leagues", "Socials", "Profiles", "Manage", "Admin"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "horizontal scroll at 768px").toBeLessThanOrEqual(0);
    for (const link of await mainNav(page).getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test("a Player without roles sees no Manage or Admin entry, and can't open them", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));

  await expect(mainNav(page).getByRole("link")).toHaveText(["Home", "Leagues", "Socials", "Profiles"]);
  // No loading boundary has started the response (docs/architecture.md, "One shell"), so notFound() still sets its status.
  for (const path of ["/manage", "/admin"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  }
});

test("a Manager sees Manage; an Admin sees Manage and Admin", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await expect(mainNav(page).getByRole("link")).toHaveText(["Home", "Leagues", "Socials", "Profiles", "Manage"]);
  await mainNav(page).getByRole("link", { name: "Manage" }).click();
  await expect(page.getByRole("heading", { name: "Manage", level: 1 })).toBeVisible();
  await expect(mainNav(page).getByRole("link", { name: "Manage" })).toHaveAttribute("aria-current", "page");

  await page.context().clearCookies();
  await logIn(page, testInfo, personaEmail(testInfo, "admin"));
  // An Admin can do everything a Manager can.
  await expect(mainNav(page).getByRole("link")).toHaveText(["Home", "Leagues", "Socials", "Profiles", "Manage", "Admin"]);
});

test("switching the acting Player survives navigation", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "parent"));
  await addFirstPlayer(page, "Pat Parent");
  await mainNav(page).getByRole("link", { name: "Profiles" }).click();
  await addAnotherPlayer(page, "Alex Junior");
  await addAnotherPlayer(page, "Sam Junior");
  const acting = page.getByTestId("acting-player");
  await expect(acting).toHaveText("Pat");
  await expectButtonsApart(page, "Profiles");

  await page.getByRole("button", { name: /switch player/ }).click();
  const sheet = page.getByRole("dialog", { name: "Play as" });
  await expect(sheet).toBeVisible();
  await expectButtonsApart(page, "Play as");
  await expectNoSeriousA11yViolations(page);
  await sheet.getByRole("button", { name: "Alex Junior" }).click();
  await expect(acting).toHaveText("Alex");

  await mainNav(page).getByRole("link", { name: "Leagues" }).click();
  await expect(page.getByRole("heading", { name: "Leagues", level: 1 })).toBeVisible();
  await expect(acting).toHaveText("Alex");

  await page.reload();
  await expect(acting).toHaveText("Alex");

  await mainNav(page).getByRole("link", { name: "Profiles" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Alex Junior" })).toContainText("Playing as");
  await expectNoSeriousA11yViolations(page);
});

test("the pages are British English, and so is the browser the tests run: its time boxes are 24-hour", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  // `locale` alone gives navigator.language and the page's own dates, but a native date or time box follows the
  // browser's language: `--lang` in playwright.config.ts. Its text can't be read, but its width shows it. A 24-hour
  // time box ("18:30") is about two thirds as wide as a date box; one with AM/PM ("06:30 PM") over four fifths
  // (71 and 89px against 108px). The date box then reads 05/03/2027, not 03/05/2027.
  await page.setContent('<input type="time" value="18:30"> <input type="date" value="2027-03-05">');
  /** How wide the browser draws a box of this type. */
  const width = (type: string): Promise<number> => page.locator(`input[type=${type}]`).evaluate((box) => box.getBoundingClientRect().width);
  expect((await width("time")) / (await width("date"))).toBeLessThan(0.75);
});

test("saving from a page left open past the session's end goes to sign in", async ({ page }, testInfo) => {
  const email = personaEmail(testInfo, "player");
  const updates = page.getByRole("switch", { name: "All notifications" });
  /** Signs in and opens Profiles, with notifications still on. */
  const openProfiles = async (): Promise<void> => {
    await logIn(page, testInfo, email);
    await page.goto("/profiles");
    await expect(updates).toBeChecked();
  };
  /** Ends the session here. Its cookie goes as the session expires, so a page left open has none to save with. */
  const expire = (): Promise<void> => page.context().clearCookies();

  await openProfiles();
  await expire();
  await updates.click();
  await expect(page, "a tap that saves by itself").toHaveURL(/\/login$/);

  await openProfiles();
  await page.getByRole("button", { name: "Add yourself" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Pat");
  await expire();
  await page.getByRole("button", { name: "Add player" }).click();
  await expect(page, "a form").toHaveURL(/\/login$/);

  // The cookie still there, and the API no longer taking it, as after signing out elsewhere with a copy of it.
  await openProfiles();
  const session = (await page.context().cookies()).find((cookie) => cookie.name === "st_session")!.value;
  await api(session).DELETE("/auth/sessions/current");
  await updates.click();
  await expect(page, "a session the API refuses").toHaveURL(/\/login$/);
});
