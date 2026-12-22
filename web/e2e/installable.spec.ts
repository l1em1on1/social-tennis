// Runs in the real project only (playwright.config.ts), which takes no snapshots.
import { expect, test } from "./support/chromatic";

test("a phone can add the app to its Home Screen, before anyone signs in", async ({ page, request }) => {
  await page.goto("/login");
  const manifestLink = await page.locator('link[rel="manifest"]').getAttribute("href");
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");

  const response = await request.get(manifestLink!, { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: "Hits & Giggles", start_url: "/", display: "standalone" });

  // What Chrome asks for before it offers to install (MDN, "Making PWAs installable").
  const icons = manifest.icons as { src: string; sizes: string }[];
  expect(icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const src of [appleIcon!, ...icons.map((icon) => icon.src)]) {
    const icon = await request.get(src, { maxRedirects: 0 });
    expect(icon.status(), src).toBe(200);
    expect(icon.headers()["content-type"], src).toBe("image/png");
  }
});
