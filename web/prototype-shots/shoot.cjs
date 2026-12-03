// Screenshots of the draw prototype's variants, signed in to the mock API as a fixture member.
const { chromium } = require("/home/l1em1on1/AI/social-tennis/.claude/worktrees/prototype-social-draw-courts/web/node_modules/@playwright/test");
const SOCIAL = "00000000-0000-4000-8000-f50000000001";
const base = "http://localhost:3000";
const [email, week, variants, tag, width = "360", height = "780"] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--lang=en-GB"] });
  const desktop = true; // a plain 360px window: mobile emulation shifted the captures
  const ctx = await browser.newContext({
    viewport: { width: Number(width), height: Number(height) },
    deviceScaleFactor: 2,
    isMobile: !desktop,
    hasTouch: !desktop,
    locale: "en-GB",
    timezoneId: "Europe/London",
  });
  const page = await ctx.newPage();
  await page.goto(`${base}/auth/verify?token=${encodeURIComponent(email)}`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("heading", { name: "Home", level: 1 }).waitFor();
  for (const v of variants.split(",")) {
    await page.setViewportSize({ width: Number(width), height: Number(height) });
    await page.goto(`${base}/socials/${SOCIAL}/weeks/${week}?variant=${v}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.waitForTimeout(1000);
    // For a still picture: no dev badge (CSSOM, which the page's CSP allows).
    await page.evaluate(() => document.querySelector("nextjs-portal")?.style.setProperty("display", "none"));
    // The draw's card alone, so the variants compare side by side; the whole page too.
    await page.screenshot({ path: `/tmp/proto-shots/${tag}-${v}.png`, fullPage: true });
    const heading = page.getByRole("heading", { name: "The draw", level: 2 });
    if (await heading.count()) {
      // The card alone on the page, then the whole page: crops of a capture came out shifted.
      await heading.first().evaluate((h) => {
        const card = h.closest("section");
        document.body.replaceChildren(card);
        document.body.style.setProperty("padding", "16px");
      });
      // A short window, so a short card isn't padded out to a screen's height.
      await page.setViewportSize({ width: Number(width), height: 100 });
      await page.screenshot({ path: `/tmp/proto-shots/${tag}-${v}-card.png`, fullPage: true });
    }
    console.log("shot", tag, v);
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
