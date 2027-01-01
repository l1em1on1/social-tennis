import { footerWords } from "@/words/footer";
import { expect, test } from "./support/chromatic";
import { logIn, personaEmail } from "./support/auth";
import { expectNoSeriousA11yViolations } from "./support/axe";

// The privacy notice: public, linked from the login page and the app shell.

test("the privacy notice opens from the login page without signing in", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("main").getByRole("link", { name: footerWords.guides })).toHaveAttribute(
    "href",
    "https://l1em1on1.github.io/social-tennis/",
  );
  await page.getByRole("link", { name: footerWords.privacy }).click();

  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { name: "Privacy notice", level: 1 })).toBeVisible();
  // From configuration: compose sets this address for the e2e builds. Shown
  // under "Who we are", under deleting your data and under objecting.
  const contact = page.getByRole("link", { name: "privacy@example.com" });
  await expect(contact).toHaveCount(3);
  await expect(contact.first()).toHaveAttribute("href", "mailto:privacy@example.com");
  await expect(page.getByText("If you email us about your data, it reaches us through Cloudflare.")).toBeVisible();
  await expect(page.getByText("If you open it at its www. address, Cloudflare sends you on to the usual one.")).toBeVisible();
  // What we hold: a level the club's managers set, and ratings worked out from results, never typed; a guest's level.
  await expect(
    page.getByText(/in each club a level, which your club's managers set, and a doubles and a singles rating worked out from results/),
  ).toBeVisible();
  await expect(page.getByText(/for someone without an account, and the level they give them\.$/)).toBeVisible();
  await expect(page.getByText(/Until then, those go by each member's level\./)).toBeVisible();
  await expect(page.getByText(/Club managers and Admins can see the number of results used and the date of the latest one/)).toBeVisible();
  await expect(page.getByText(/Club managers and Admins can see all club ratings/)).toBeVisible();
  await expect(
    page.getByText(/Admins: .*levels and ratings for members and players from past results.*how many results counted/),
  ).toBeVisible();
  await expect(page.getByText(/Managers: .*how many results counted and the date of the last one/)).toBeVisible();
  // A Social's own rating: held, and seen by the others in it only where its managers show it.
  await expect(
    page.getByText(
      /members don't, unless its managers choose to show it\. Then everyone who can see the social's lists sees it by the player's name\. It starts from the player's level, so others can roughly tell that level from it/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      /where it keeps scores and its managers choose to show them, each player's rating in it, which gives a rough idea of their level\./,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/All approved club members can see club stats by player, including results from invitation-only socials/),
  ).toBeVisible();
  // Social invitations: what's kept, who sees it, and for how long.
  await expect(page.getByText(/^Which players a social's managers invite to it, and when/)).toBeVisible();
  await expect(page.getByText(/and who's invited to each of the club's socials, with their email addresses\./)).toBeVisible();
  await expect(page.getByText(/Who's invited to a social is kept as long as the social is/)).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test.describe("signed in", () => {
  // Ends on the same page as the test above, which takes its snapshot.
  test.use({ disableAutoSnapshot: true });

  test("the app shell links to the privacy notice", async ({ page }, testInfo) => {
    await logIn(page, testInfo, personaEmail(testInfo, "player"));
    await expect(page.getByRole("main").getByRole("link", { name: footerWords.guides })).toHaveAttribute(
      "href",
      "https://l1em1on1.github.io/social-tennis/",
    );
    await page.getByRole("main").getByRole("link", { name: footerWords.privacy }).click();

    await expect(page.getByRole("heading", { name: "Privacy notice", level: 1 })).toBeVisible();
  });
});
