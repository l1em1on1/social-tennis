import { homeWords } from "@/words/home";
import { pageErrorWords } from "@/words/page-errors";
import { navigationWords, switcherWords } from "@/words/navigation";
import { mainNav, adminLinks, managerLinks, playerLinks } from "./support/nav";
import { expect, test } from "./support/chromatic";
import { api } from "./support/api";
import { addAnotherPlayer, addFirstPlayer, logIn, personaEmail } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { expectButtonsApart } from "./support/spacing";
import { notificationWords } from "@/words/notifications";
import { profileWords } from "@/words/profiles";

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
  const bell = (await page.getByRole("banner").getByRole("link", { name: notificationWords.title }).boundingBox())!;
  const acting = (await page.getByTestId("acting-player").boundingBox())!;
  expect(bell.width).toBeGreaterThanOrEqual(44);
  expect(bell.height).toBeGreaterThanOrEqual(44);
  expect(acting.x).toBeGreaterThanOrEqual(bell.x + bell.width);
  expect(acting.width, "the Player's name").toBeGreaterThanOrEqual(48);

  // With a second Player it's a button, and "Playing as" still has its one line.
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await addAnotherPlayer(page, "Sam Smith");
  const words = page.getByRole("banner").getByText(switcherWords.playingAs);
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
    const nav = page.getByRole("banner").getByRole("navigation", { name: navigationWords.main });
    await expect(nav.getByRole("link")).toHaveText(adminLinks);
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

test("the first Tab is a link past the header, which works again on the next page and leaves Back alone", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager-admin"));
  const skip = page.getByRole("link", { name: navigationWords.skip });
  const main = page.getByRole("main");

  await expect(skip).not.toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });

  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();
  await expect(skip).not.toBeInViewport();

  await page.keyboard.press("Tab");
  const first = main.locator("a[href], button, input, select").filter({ visible: true }).first();
  await expect(first).toBeFocused();
  const header = (await page.getByRole("banner").boundingBox())!;
  expect((await first.boundingBox())!.y, "below the sticky header").toBeGreaterThanOrEqual(header.y + header.height);

  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await expect(page.getByRole("heading", { name: profileWords.title, level: 1 })).toBeVisible();
  await skip.focus();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();

  await page.goBack();
  await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();
});

test.describe("at the narrow end of lg, where the labels show", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("the header fits six labelled entries and a Player with a long name", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "manager-admin"));
    await addFirstPlayer(page, "Bartholomew Featherstonehaugh");

    const nav = mainNav(page);
    await expect(nav.getByRole("link")).toHaveText(adminLinks);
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
    await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
    await addAnotherPlayer(page, "Bartholomew Featherstonehaugh Junior");
    await mainNav(page).getByRole("link", { name: navigationWords.home }).click();
    await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();

    // Icons only here, each still named by its label.
    await expect(mainNav(page).getByRole("link")).toHaveText(adminLinks);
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

  await expect(mainNav(page).getByRole("link")).toHaveText(playerLinks);
  // No loading boundary has started the response (docs/architecture.md, "One shell"), so notFound() still sets its status.
  for (const path of ["/manage", "/admin"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: pageErrorWords.missing })).toBeVisible();
  }
});

test("a Manager sees Manage; an Admin sees Manage and Admin", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "manager"));
  await expect(mainNav(page).getByRole("link")).toHaveText(managerLinks);
  await mainNav(page).getByRole("link", { name: navigationWords.manage }).click();
  await expect(page.getByRole("heading", { name: navigationWords.manage, level: 1 })).toBeVisible();
  await expect(mainNav(page).getByRole("link", { name: navigationWords.manage })).toHaveAttribute("aria-current", "page");

  await page.context().clearCookies();
  await logIn(page, testInfo, personaEmail(testInfo, "admin"));
  // An Admin can do everything a Manager can.
  await expect(mainNav(page).getByRole("link")).toHaveText(adminLinks);
});

test("switching the acting Player survives navigation", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "parent"));
  await addFirstPlayer(page, "Pat Parent");
  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await addAnotherPlayer(page, "Alex Junior");
  await addAnotherPlayer(page, "Sam Junior");
  const acting = page.getByTestId("acting-player");
  await expect(acting).toHaveText("Pat");
  await expectButtonsApart(page, "Profiles");

  await page.getByRole("button", { name: switcherWords.switchPlayer }).click();
  const sheet = page.getByRole("dialog", { name: switcherWords.title });
  await expect(sheet).toBeVisible();
  await expectButtonsApart(page, switcherWords.title);
  await expectNoSeriousA11yViolations(page);
  await sheet.getByRole("button", { name: "Alex Junior" }).click();
  await expect(acting).toHaveText("Alex");

  await mainNav(page).getByRole("link", { name: navigationWords.leagues }).click();
  await expect(page.getByRole("heading", { name: "Leagues", level: 1 })).toBeVisible();
  await expect(acting).toHaveText("Alex");

  await page.reload();
  await expect(acting).toHaveText("Alex");

  await mainNav(page).getByRole("link", { name: navigationWords.profiles }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Alex Junior" })).toContainText(profileWords.players.acting);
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
  const width = (type: string): Promise<number> => page.locator(`input[type=${type}]`).evaluate((box) => box.getBoundingClientRect().width);
  expect((await width("time")) / (await width("date"))).toBeLessThan(0.75);
});

test("saving from a page left open past the session's end goes to sign in", async ({ page }, testInfo) => {
  const email = personaEmail(testInfo, "player");
  const updates = page.getByRole("switch", { name: notificationWords.switches.all.label });
  const openProfiles = async (): Promise<void> => {
    await logIn(page, testInfo, email);
    await page.goto("/profiles");
    await expect(updates).toBeChecked();
  };
  // The cookie goes as the session expires, so a page left open has none to save with.
  const expire = (): Promise<void> => page.context().clearCookies();

  await openProfiles();
  await expire();
  await updates.click();
  await expect(page, "a tap that saves by itself").toHaveURL(/\/login$/);

  await openProfiles();
  await page.getByRole("button", { name: profileWords.players.add.yourself }).click();
  await page.getByLabel(profileWords.players.add.nameLabel, { exact: true }).fill("Pat");
  await expire();
  await page.getByRole("button", { name: profileWords.players.add.submit }).click();
  await expect(page, "a form").toHaveURL(/\/login$/);

  // The cookie still there, and the API no longer taking it, as after signing out elsewhere with a copy of it.
  await openProfiles();
  const session = (await page.context().cookies()).find((cookie) => cookie.name === "st_session")!.value;
  await api(session).DELETE("/auth/sessions/current");
  await updates.click();
  await expect(page, "a session the API refuses").toHaveURL(/\/login$/);
});
