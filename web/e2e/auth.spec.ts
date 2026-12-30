import { homeWords } from "@/words/home";
import { signInWords } from "@/words/sign-in";
import { APP_NAME } from "@/lib/app";
import { footerWords } from "@/words/footer";
import { expect, test } from "./support/chromatic";
import { logIn, personaEmail, requestSignInLink, takeNewestSignInCode } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { profileWords } from "@/words/profiles";

test("an anonymous visitor is sent to the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page).toHaveTitle(`${signInWords.title} · ${APP_NAME}`);
  await expectNoSeriousA11yViolations(page);
});

test("opening the emailed link asks for a button press before signing in", async ({ page }, testInfo) => {
  await page.goto(await requestSignInLink(page, testInfo, personaEmail(testInfo, "player")));
  await expect(page).toHaveTitle(`${signInWords.signIn} · ${APP_NAME}`);
  await expect(page.getByRole("button", { name: signInWords.signIn, exact: true })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("a form shows it is working and ignores a second press", async ({ page }, testInfo) => {
  await page.goto("/login");
  await page.getByLabel(signInWords.email).fill(personaEmail(testInfo, "player"));

  // Hold the form's request, as a cold server would.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let posts = 0;
  await page.route("**/login", async (route) => {
    if (route.request().method() === "POST") {
      posts += 1;
      await held;
    }
    await route.continue();
  });

  const button = page.getByRole("button", { name: signInWords.request }).or(page.getByRole("button", { name: signInWords.sending }));
  await button.click();
  await expect(button).toBeDisabled();
  await expect(button).toHaveText(signInWords.sending);
  await button.click({ force: true });

  release();
  await expect(page.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();
  await expect(page.getByText(signInWords.spam)).toBeVisible();
  expect(posts).toBe(1);
});

test.describe("after asking for a link", () => {
  test.use({ disableAutoSnapshot: true });

  // In every environment: nothing but the email signs anyone in (ADR-0009).
  test("the page offers no way to sign in without the email", async ({ page }, testInfo) => {
    await requestSignInLink(page, testInfo, personaEmail(testInfo, "player"));

    await expect(page.locator('[href*="/auth/verify"]')).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link")).toHaveText([footerWords.privacy, footerWords.guides]);
    await expect(page.getByRole("main").getByRole("button")).toHaveText([signInWords.signIn, signInWords.again]);
  });
});

test("the emailed code signs in the browser that asked, even after the page is opened again", async ({ page, browser }, testInfo) => {
  const email = personaEmail(testInfo, "player");
  await requestSignInLink(page, testInfo, email);
  const key = (await page.context().cookies()).find((cookie) => cookie.name === "st_sign_in")!.value;
  const code = await takeNewestSignInCode(email, key);

  // Another browser has no request for the code to answer: it's asked for an address.
  const other = await (await browser.newContext()).newPage();
  await other.goto("/login");
  await expect(other.getByLabel(signInWords.code)).toHaveCount(0);
  await other.context().close();

  // As on a phone that closed the app while its owner read the email.
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel(signInWords.code).fill("0000 0000");
  await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
  await expect(page.getByText(signInWords.problems["invalid-code"].title)).toBeVisible();
  await page.getByLabel(signInWords.code).fill(code);
  await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
  await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();
  expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain("st_sign_in");
});

test("the emailed code goes back to the club's join link the sign-in started from", async ({ page }, testInfo) => {
  const email = personaEmail(testInfo, "player");
  const join = "a".repeat(22);
  await page.goto(`/login?join=${join}`);
  await page.getByLabel(signInWords.email).fill(email);
  await page.getByRole("button", { name: signInWords.request }).click();
  await expect(page.getByRole("heading", { name: signInWords.checkInbox })).toBeVisible();
  const key = (await page.context().cookies()).find((cookie) => cookie.name === "st_sign_in")!.value;
  await page.getByLabel(signInWords.code).fill(await takeNewestSignInCode(email, key));
  await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/join/${join}$`));
});

test("after asking for a new email, the first one's code still signs in", async ({ page }, testInfo) => {
  const email = personaEmail(testInfo, "player");
  await requestSignInLink(page, testInfo, email);
  const key = (await page.context().cookies()).find((cookie) => cookie.name === "st_sign_in")!.value;
  const firstCode = await takeNewestSignInCode(email, key);

  // The first email turns up while they're about to ask again.
  await page.getByRole("button", { name: signInWords.again }).click();
  await expect(page.getByLabel(signInWords.email)).toBeVisible();
  await page.getByRole("button", { name: signInWords.haveCode }).click();
  await expect(page.getByLabel(signInWords.code)).toBeVisible();

  // Or after they have: the browser keeps what it was given for both.
  await page.getByRole("button", { name: signInWords.again }).click();
  await page.getByLabel(signInWords.email).fill(email);
  await page.getByRole("button", { name: signInWords.request }).click();
  await page.getByLabel(signInWords.code).fill(firstCode);
  await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
  await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();
});

test("after a link that failed, the page asks for the new email's code, and still does when opened again", async ({ page }, testInfo) => {
  await page.goto("/login?error=invalid-link");
  await page.getByLabel(signInWords.email).fill(personaEmail(testInfo, "player"));
  await page.getByRole("button", { name: signInWords.request }).click();
  await expect(page.getByLabel(signInWords.code)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(signInWords.code)).toBeVisible();
  await expect(page.getByText(signInWords.problems["invalid-link"].title)).toHaveCount(0);
});

test("a sign-in address with no token goes back to the login page", async ({ page }) => {
  await page.goto("/auth/verify");
  await expect(page).toHaveURL(/\/login\?error=invalid-link$/);
  await expect(page.getByText(signInWords.problems["invalid-link"].title)).toBeVisible();
});

test("a link a mail scanner has already fetched still signs the User in", async ({ page }, testInfo) => {
  const link = await requestSignInLink(page, testInfo, personaEmail(testInfo, "player"));

  // A scanner follows the link with a GET, and doesn't press buttons.
  expect((await page.request.get(link)).ok()).toBe(true);

  await page.goto(link);
  await page.getByRole("button", { name: signInWords.signIn, exact: true }).click();
  await expect(page.getByRole("heading", { name: homeWords.title, level: 1 })).toBeVisible();
});

test("logging in lands on Home, and logging out ends the session", async ({ page }, testInfo) => {
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await expect(page).toHaveTitle(APP_NAME);
  await expect(page.getByText(profileWords.account.signedInAs(personaEmail(testInfo, "player")))).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("link", { name: "Profiles" }).click();
  const loggingOut = page.waitForResponse(async (response) =>
    /^(__Host-)?st_session=;/m.test((await response.headerValue("set-cookie")) ?? ""),
  );
  await page.getByRole("button", { name: profileWords.account.logOut }).click();
  await expect(page).toHaveURL(/\/login$/);

  // The browser drops the cookie only if its expiry repeats the attributes it
  // was set with; over https, a `__Host-` expiry without Secure is ignored.
  // This runs over http, so it checks the rest of them: HttpOnly and Path=/
  // come only from the shared cookieOptions(), which also sets Secure.
  const expiry = ((await (await loggingOut).headerValue("set-cookie")) ?? "")
    .split("\n")
    .find((line) => /^(__Host-)?st_session=;/.test(line));
  expect(expiry).toMatch(/Path=\//i);
  expect(expiry).toMatch(/HttpOnly/i);
  expect(expiry).toMatch(/SameSite=lax/i);
  const names = (await page.context().cookies()).map((cookie) => cookie.name);
  expect(names).not.toContain("st_session");
  expect(names).not.toContain("__Host-st_session");

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});
