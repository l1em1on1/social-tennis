// Screenshots of the draw prototype's variants, signed in to the mock API as a fixture member.
const { chromium } = require("@playwright/test");
const SOCIAL = "00000000-0000-4000-8000-f50000000001";
const base = process.env.BASE ?? "http://web:3000";
const [email, week, variants, tag, width = "360", height = "780"] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const desktop = Number(width) > 700;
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
    await page.goto(`${base}/socials/${SOCIAL}/weeks/${week}?variant=${v}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.waitForTimeout(1000);
    // For a still picture: no switcher or dev badge over the draw, and the header and nav in the page's flow, so a
    // capture of the card alone doesn't paint them over it (CSSOM, which the page's CSP allows).
    await page.evaluate(() => {
      document.querySelector("[data-prototype-switcher]")?.style.setProperty("display", "none");
      document.querySelector("nextjs-portal")?.style.setProperty("display", "none");
      document.querySelectorAll("header, nav").forEach((el) => el.style.setProperty("position", "static"));
    });
    // The draw's card alone, so the variants compare side by side; the whole page too.
    const card = page.locator("section").filter({ has: page.getByRole("heading", { name: "The draw", level: 2 }) }).first();
    if (await card.count()) await card.screenshot({ path: `/shots/${tag}-${v}-card.png` });
    await page.screenshot({ path: `/shots/${tag}-${v}.png`, fullPage: true });
    console.log("shot", tag, v);
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
