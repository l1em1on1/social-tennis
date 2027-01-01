import { expect, test } from "@playwright/test";

/** The stats tables' widths on a computer, which the stories' own plays never see: they run at a phone's width. */
test.use({ viewport: { width: 1280, height: 800 } });

test("the stats tables match on a computer, and stay narrow enough to read along", async ({ page }) => {
  const sizes = [];
  for (const story of ["stats-statssummary--club", "stats-statssummary--league", "stats-socialstats--with-a-guest"]) {
    await page.goto(`/iframe.html?id=${story}&viewMode=story`);
    const table = page.getByRole("table");
    const row = table.getByRole("row", { name: /^Alex Morgan/ });
    await expect(row).toBeVisible();
    sizes.push({ width: (await table.boundingBox())!.width, row: (await row.boundingBox())!.height });
  }
  expect(sizes[0].width).toBeLessThan(740);
  expect(sizes).toEqual([sizes[0], sizes[0], sizes[0]]);
});
