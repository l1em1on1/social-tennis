// Runs in the real project only (playwright.config.ts), which takes no snapshots: those come
// from the fixed data (screens.spec.ts, #234). `test` is e2e/support/chromatic.ts's all the same.
import { expect, test } from "./support/chromatic";
import { asAdmin } from "./support/api";
import { logIn, personaEmail, uniqueName, userIdOf } from "./support/auth";

// What these pages show is a refusal, the same for any Club, so there is nothing to review.
test.use({ disableAutoSnapshot: true });

test("a manager of one Club can't open another Club's League, whether or not they can see it", async ({ page }, testInfo) => {
  // Sign-in and several API calls: over the default timeout on a busy real-API run.
  test.slow();
  const email = personaEmail(testInfo, "elsewhere");
  await logIn(page, testInfo, email);

  // A Club of their own to manage, and a League in the suite's Club.
  const own = uniqueName(testInfo, "Zz Elsewhere Tennis Club");
  const club = (await asAdmin().POST("/clubs", { body: { name: own } })).data!;
  await asAdmin().PUT("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId: club.id, userId: await userIdOf(email) } } });
  const league = (
    await asAdmin().POST("/clubs/{clubId}/leagues", {
      params: { path: { clubId: process.env.E2E_CLUB_ID! } },
      body: {
        name: uniqueName(testInfo, "Other Club's League"),
        type: "SinglesMen",
        structure: "Divisional",
        startDate: "2030-12-01",
        endDate: "2031-03-31",
        stageLength: { count: 1, unit: "Months" },
        stageRoll: "Manual",
        scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
      },
    })
  ).data!;

  // Manage is theirs, with their Club alone.
  await page.goto("/manage");
  await expect(page.getByRole("heading", { name: own, level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Join link" })).toHaveCount(1);

  // A stranger to that Club: the League isn't there (the API answers 404).
  await page.goto(`/manage/leagues/${league.id}`);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();

  // In that Club as a Player, they can see it but not run it (403): the page says the same.
  await asAdmin().POST("/clubs/{clubId}/players", {
    params: { path: { clubId: process.env.E2E_CLUB_ID! } },
    body: { name: uniqueName(testInfo, "Elsie Where"), email },
  });
  for (const path of ["", "/start", "/close"]) {
    await page.goto(`/manage/leagues/${league.id}${path}`);
    await expect(page.getByRole("heading", { name: "Page not found" }), `${path || "/"}`).toBeVisible();
  }
});
