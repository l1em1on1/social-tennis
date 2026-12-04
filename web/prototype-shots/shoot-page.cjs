// A whole page of the prototype, signed in to the mock API as a fixture person, at a phone's width.
// node shoot-page.cjs <email> <path> <out.png> [width] [cardHeading]
const { chromium } = require("/home/l1em1on1/AI/social-tennis/.claude/worktrees/prototype-social-draw-courts/web/node_modules/@playwright/test");
const base = "http://localhost:3000";
const [email, path, out, width = "360", cardHeading] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--lang=en-GB"] });
  const ctx = await browser.newContext({
    viewport: { width: Number(width), height: 780 },
    deviceScaleFactor: 2,
    locale: "en-GB",
    timezoneId: "Europe/London",
  });
  const page = await ctx.newPage();
  await page.goto(`${base}/auth/verify?token=${encodeURIComponent(email)}`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("heading", { name: "Home", level: 1 }).waitFor();
  await page.goto(`${base}${path}`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForTimeout(1200);
  // No dev badge, and no bottom nav drawn mid-page in a full-page picture (CSSOM, which the page's CSP allows).
  await page.evaluate(() => {
    document.querySelector("nextjs-portal")?.style.setProperty("display", "none");
    document.querySelector('nav[aria-label="Main"]')?.style.setProperty("display", "none");
  });
  if (cardHeading) {
    // One card alone on the page (crops of a capture came out shifted), in a short window so it isn't padded out.
    await page.getByRole("heading", { name: cardHeading, level: 2 }).first().evaluate((h) => {
      document.body.replaceChildren(h.closest("section"));
      document.body.style.setProperty("padding", "16px");
    });
    await page.setViewportSize({ width: Number(width), height: 100 });
  }
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  console.log("shot", out);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
