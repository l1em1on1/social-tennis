import { homeWords } from "@/words/home";
import type { BrowserContext, Page, Request, TestInfo, Locator } from "@playwright/test";
import { addFirstPlayer, logIn, personaEmail } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";
import { inTheDatabase } from "./support/database";
import { cspViolations, recordCspViolations } from "./support/csp";
import { expect, test } from "./support/chromatic";
import { notificationWords, pushWords } from "@/words/notifications";
import { profileWords } from "@/words/profiles";

const { switches } = notificationWords;
/** Games and socials are on for a new User. */
const TURNED_ON = pushWords.said.on("there's news of your games, or of your socials");

// A browser has service workers only on https or localhost: this lets the e2e network's plain http pass. It takes the
// whole Chromium, as the headless shell the other specs run in ignores the flag.
test.use({
  channel: "chromium",
  launchOptions: {
    args: ["--lang=en-GB", `--unsafely-treat-insecure-origin-as-secure=${process.env.E2E_REAL_URL ?? "http://web-e2e:3000"}`],
    env: { LANGUAGE: "en_GB" },
  },
});

/**
 * Stands in for the browser's push service, which the test browser has none of: subscribing gives a new address, kept
 * across pages as a browser keeps it. The rest is real: the permission, the service worker, the API.
 */
async function withPushService(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const KEPT = "test-subscription";
    const KEY = "test-subscription-key";
    const subscription = (endpoint: string): Record<string, unknown> => ({
      get options() {
        const key = localStorage.getItem(KEY)!.replaceAll("-", "+").replaceAll("_", "/");
        return { applicationServerKey: Uint8Array.from(atob(key), (one) => one.charCodeAt(0)).buffer };
      },
      toJSON: () => ({ endpoint, keys: { p256dh: "B".padEnd(86, "A") + "A", auth: "A".repeat(22) } }),
      unsubscribe: async () => {
        localStorage.removeItem(KEPT);
        return true;
      },
    });
    Object.assign(PushManager.prototype, {
      subscribe: async ({ applicationServerKey }: { applicationServerKey: string }) => {
        localStorage.setItem(KEY, applicationServerKey);
        // Kept until unsubscribed, whoever signs in meanwhile.
        const endpoint = `https://fcm.googleapis.com/fcm/send/${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(KEPT, endpoint);
        return subscription(endpoint);
      },
      getSubscription: async () => {
        const kept = localStorage.getItem(KEPT);
        return kept && subscription(kept);
      },
    });
  });
}

const kept = (page: Page): Promise<string | null> => page.evaluate(() => localStorage.getItem("test-subscription"));
const theSwitch = (page: Page): Locator => page.getByRole("switch", { name: pushWords.label });

async function turnOn(page: Page): Promise<void> {
  await page.goto("/profiles");
  await expect(theSwitch(page)).not.toBeChecked();
  await theSwitch(page).click();
  await expect(page.getByText(TURNED_ON)).toBeVisible();
  await expect(theSwitch(page)).toBeChecked();
}

/** As when 30 days are up: the browser has no session any more, and nobody logged out. */
const expireSession = (context: BrowserContext): Promise<void> => context.clearCookies();

test.describe("a browser that allows notifications", () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(["notifications"]);
    await withPushService(page);
  });

  test("notifications on this device stay as you leave them", async ({ page }, testInfo) => {
    await recordCspViolations(page);
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await turnOn(page);
    expect(await cspViolations(page)).toEqual([]);
    await page.reload();
    await expect(theSwitch(page)).toBeChecked();

    await theSwitch(page).click();
    await expect(page.getByText(pushWords.said.off)).toBeVisible();
    await expect(theSwitch(page)).not.toBeChecked();
    expect(await kept(page)).toBeNull();
  });

  const offer = (page: Page): Locator =>
    page.getByRole("heading", { name: pushWords.offer.title.games }).or(page.getByRole("heading", { name: pushWords.offer.title.socials }));

  /** Scripts and all: only then would the offer show. */
  async function openHome(page: Page): Promise<void> {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  }

  async function logInAgain(page: Page, testInfo: TestInfo, email: string): Promise<void> {
    await page.goto("/profiles");
    await page.getByRole("button", { name: profileWords.account.logOut }).click();
    await expect(page).toHaveURL(/\/login/);
    await logIn(page, testInfo, email);
  }

  test("Home offers them once you've said who you are, until they're on", async ({ page }, testInfo) => {
    const email = personaEmail(testInfo, "player");
    await logIn(page, testInfo, email);
    await openHome(page);
    await expect(page.getByLabel(homeWords.name)).toBeVisible();
    await expect(offer(page)).toHaveCount(0);
    await addFirstPlayer(page, "Pat");
    await expect(offer(page)).toBeVisible();
    await expectNoSeriousA11yViolations(page);

    await page.getByRole("button", { name: pushWords.offer.turnOn }).click();
    await expect(page.getByText(TURNED_ON)).toBeVisible();
    await openHome(page);
    await expect(offer(page)).toHaveCount(0);
    await page.goto("/profiles");
    await expect(theSwitch(page)).toBeChecked();

    // Logging out turns them off, and isn't a no.
    await logInAgain(page, testInfo, email);
    await expect(offer(page)).toBeVisible();
  });

  test("Home doesn't offer them after a no, there or on Profiles, until they've been on again", async ({ page }, testInfo) => {
    const email = personaEmail(testInfo, "player");
    await logIn(page, testInfo, email);
    await addFirstPlayer(page, "Pat");
    await page.getByRole("button", { name: pushWords.offer.dismiss }).click();
    await expect(offer(page)).toHaveCount(0);
    await openHome(page);
    await expect(offer(page)).toHaveCount(0);

    // Turning them on takes the no back.
    await turnOn(page);
    await logInAgain(page, testInfo, email);
    await expect(offer(page)).toBeVisible();

    await turnOn(page);
    await theSwitch(page).click();
    await expect(page.getByText(pushWords.said.off)).toBeVisible();
    await openHome(page);
    await expect(offer(page)).toHaveCount(0);
  });

  test("Home offers only what would come, and nothing with everything off", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await addFirstPlayer(page, "Pat");
    await expect(offer(page)).toBeVisible();
    async function flip(name: string): Promise<void> {
      await page.goto("/profiles");
      await page.getByRole("switch", { name, exact: true }).click();
      await expect(page.getByText(switches.saved)).toBeVisible();
      await openHome(page);
    }

    await flip(switches.groups.Games.label);
    await expect(offer(page)).toHaveText(pushWords.offer.title.socials);
    await flip(switches.groups.Socials.label);
    await expect(offer(page)).toHaveCount(0);
    await flip(switches.groups.Games.label);
    await expect(offer(page)).toHaveText(pushWords.offer.title.games);
    await flip(switches.all.label);
    await expect(offer(page)).toHaveCount(0);
  });

  test("logging out turns them off", async ({ page }, testInfo) => {
    const email = personaEmail(testInfo, "player");
    await logIn(page, testInfo, email);
    await turnOn(page);
    await page.getByRole("button", { name: profileWords.account.logOut }).click();
    await expect(page).toHaveURL(/\/login/);
    expect(await kept(page)).toBeNull();

    await logIn(page, testInfo, email);
    await page.goto("/profiles");
    await expect(theSwitch(page)).not.toBeChecked();
  });

  test("after an expired session they come back for you, and not for someone else", async ({ page, context }, testInfo) => {
    const email = personaEmail(testInfo, "player");
    await logIn(page, testInfo, email);
    await turnOn(page);

    await expireSession(context);
    await logIn(page, testInfo, email);
    await page.goto("/profiles");
    await expect(theSwitch(page)).toBeChecked();

    await expireSession(context);
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await expect.poll(() => kept(page)).toBeNull();
    await page.goto("/profiles");
    await expect(theSwitch(page)).not.toBeChecked();
  });

  test("once the browser has dropped them, the switch says off, and Home offers them again", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await addFirstPlayer(page, "Pat");
    await turnOn(page);
    // As a browser does when notifications are blocked in its settings, then allowed again.
    await page.evaluate(() => localStorage.removeItem("test-subscription"));

    // Straight to Home, which finds it gone as Profiles would.
    await openHome(page);
    await expect(offer(page)).toBeVisible();

    await page.goto("/profiles");
    await expect(theSwitch(page)).not.toBeChecked();
    await page.reload();
    await expect(theSwitch(page)).not.toBeChecked();
  });

  test("once the browser has dropped them, Profiles alone turns the switch off", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await turnOn(page);
    await page.evaluate(() => localStorage.removeItem("test-subscription"));
    await page.reload();
    await expect(theSwitch(page)).not.toBeChecked();
  });

  test("they stay on for the key they were made with, and go off when it's replaced", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await turnOn(page);
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(theSwitch(page)).toBeChecked();

    await page.evaluate(() => localStorage.setItem("test-subscription-key", "B".padEnd(87, "A")));
    await page.reload();
    await expect(theSwitch(page)).not.toBeChecked();
    expect(await kept(page)).toBeNull();
  });

  test("turned off, they stay off when the answer never came", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await addFirstPlayer(page, "Pat");
    await turnOn(page);
    // The save goes nowhere, as with no signal, and the app is opened again.
    await page.route("**/profiles", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
    await theSwitch(page).click();
    await expect(page.getByText(pushWords.said.failed)).toBeVisible();
    await page.unroute("**/profiles");

    await page.goto("/profiles");
    await expect(theSwitch(page)).not.toBeChecked();
    // It was still a no.
    await openHome(page);
    await expect(offer(page)).toHaveCount(0);
  });

  test("a switch tapped after the session ended goes to sign in", async ({ page, context }, testInfo) => {
    const email = personaEmail(testInfo, "player");
    await logIn(page, testInfo, email);
    await turnOn(page);
    await expireSession(context);
    await theSwitch(page).click();
    await expect(page).toHaveURL(/\/login/);

    // The cookie still there, and the API no longer taking it.
    await logIn(page, testInfo, email);
    await turnOn(page);
    await inTheDatabase(`UPDATE "SessionTokens" SET "RevokedAt" = now() WHERE "UserId" = (SELECT "Id" FROM "Users" WHERE "Email" = $1)`, [
      email,
    ]);
    await theSwitch(page).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("a push shows its one line and has the bell count again, and a tap brings an open page up to date", async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await turnOn(page);

    const devtools = await context.newCDPSession(page);
    const registration = new Promise<string>((resolve) =>
      devtools.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
        const ours = registrations.find((one) => one.scopeURL.startsWith(baseURL!));
        if (ours) resolve(ours.registrationId);
      }),
    );
    await devtools.send("ServiceWorker.enable");
    // Asked what's showing while it's still putting one up, Chromium now and then drops it: so nothing asks until the
    // worker has shown it.
    const [worker] = context.serviceWorkers();
    await worker!.evaluate(() => {
      const scope = globalThis as unknown as { registration: ServiceWorkerRegistration; hasShown: Promise<void> };
      const show = scope.registration.showNotification.bind(scope.registration);
      scope.hasShown = new Promise((resolve, reject) => {
        scope.registration.showNotification = (...args) => {
          const showing = show(...args);
          showing.then(resolve, reject);
          return showing;
        };
      });
    });
    // A prefetch is marked as one, and refreshes nothing.
    const refreshes = (request: Request): boolean =>
      request.headers()["rsc"] === "1" && !request.headers()["next-router-prefetch"] && request.url().includes("/profiles");
    const refreshedByThePush: Request[] = [];
    const note = (request: Request): void => void (refreshes(request) && refreshedByThePush.push(request));
    page.on("request", note);
    const counted = page.waitForResponse("**/notifications/unread");
    await devtools.send("ServiceWorker.deliverPushMessage", {
      origin: baseURL!,
      registrationId: await registration,
      data: JSON.stringify({ title: "A game date has been agreed", path: "/profiles", tag: "the-game" }),
    });
    await worker!.evaluate(() => (globalThis as unknown as { hasShown: Promise<void> }).hasShown);
    expect(await (await counted).json()).toEqual({ unread: expect.any(Number) });
    // Any form open on the page stays as it was.
    expect(refreshedByThePush).toEqual([]);
    page.off("request", note);

    const shown = (): Promise<{ title: string; tag: string; data: unknown }[]> =>
      page.evaluate(async () => {
        const { getNotifications } = ServiceWorkerRegistration.prototype;
        const all = await getNotifications.call(await navigator.serviceWorker.ready);
        return all.map(({ title, tag, data }) => ({ title, tag, data }));
      });
    expect(await shown()).toEqual([{ title: "A game date has been agreed", tag: "the-game", data: { path: "/profiles" } }]);

    // A tap, as the browser tells the worker of one. No test can give it the right to focus or open a window.
    const refreshed = page.waitForRequest(refreshes);
    await worker!.evaluate(async () => {
      const scope = globalThis as unknown as { registration: ServiceWorkerRegistration } & EventTarget;
      const [notification] = await scope.registration.getNotifications();
      const Tap = (globalThis as unknown as { NotificationEvent: new (type: string, init: object) => Event }).NotificationEvent;
      scope.dispatchEvent(new Tap("notificationclick", { notification }));
    });
    await refreshed;
    await expect.poll(shown).toEqual([]);
  });
});

test("a browser that blocks notifications says how to allow them", async ({ page }, testInfo) => {
  await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "denied" }));
  await logIn(page, testInfo, personaEmail(testInfo, "player"));
  await page.goto("/profiles");
  await expect(page.getByText(pushWords.cant.blocked)).toBeVisible();
  await expect(theSwitch(page)).toHaveCount(0);
});
