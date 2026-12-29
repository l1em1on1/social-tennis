import { navigationWords } from "@/words/navigation";
import { expect, test as base } from "@chromatic-com/playwright";
import type { Page } from "@playwright/test";

export { expect };

/**
 * Waits until every part of the page React streamed is showing. Behind a
 * Suspense boundary, its fallback shows first, where a `<template id="B:…">`
 * marks the boundary. The part then arrives in a hidden `<div id="S:…">` (a
 * `<template id="P:…">` holds the place of a part still to come), and React
 * swaps it in for the fallback. The signed-in pages have no such boundary
 * (docs/architecture.md, "One shell"); this keeps one added later honest. React 19.3 queues the
 * swap: react-dom-server's `$RC` lists the boundary and `$RV` reveals the list,
 * up to 300 ms after the last reveal. Until then the page is in the DOM but
 * hidden. A test's last check that matches hidden elements, such as
 * `getByLabel(…).toHaveValue(…)`, passed on that copy, and Chromatic captured
 * the fallback. `getByRole` and `toBeVisible` don't match hidden elements, so
 * they wait. Once the swap is done, React has removed every marker. If they're
 * still there at the timeout, the test fails instead of saving a fallback.
 */
async function streamedContentShown(page: Page): Promise<void> {
  await expect(
    page.locator('template[id^="B:"], template[id^="P:"], div[hidden][id^="S:"]'),
    "the page's streamed content is still hidden: the capture would show its loading fallback",
  ).toHaveCount(0);
}

/**
 * Chromatic captures the whole page but draws a fixed element once, where it
 * sits on load, so on a page taller than the screen the bottom nav would cover
 * the content at the screen's bottom edge. Just before each capture, a
 * page that doesn't fit the screen gets the nav in normal flow, drawn once at
 * its end. One that fits keeps it pinned, as a phone shows it. The nav lives
 * in the header, so below the `md` breakpoint it is moved to the end of
 * the shell for the capture; from `md` up it is a top bar in the header, drawn
 * where it is. It isn't put back: the test is over.
 */
async function navInFlow(page: Page): Promise<void> {
  await page.evaluate((label) => {
    if (document.documentElement.scrollHeight <= window.innerHeight) return;
    if (window.matchMedia("(width >= 48rem)").matches) return;
    const selector = `nav[aria-label="${CSS.escape(label)}"]`;
    const nav = document.querySelector<HTMLElement>(selector);
    const shell = nav?.closest("header")?.parentElement;
    if (!nav || !shell) return;
    const style = document.createElement("style");
    // The page's Content-Security-Policy admits only styles with its nonce
    // (ADR-0004), so this one takes the nonce Next.js gave the page's scripts.
    style.nonce = document.querySelector<HTMLElement>("[nonce]")?.nonce ?? "";
    style.textContent = `${selector} { position: static !important; }`;
    document.head.append(style);
    shell.append(nav);
  }, navigationWords.main);
}

/**
 * Put on a `mock` test, sends the page it ends on to Chromatic: `test("…", PICTURED, async …)`. Snapshots are a paid
 * allowance, so only the busiest pages have it (ADR-0009). It's a tag, not a `describe` with `test.use`, since
 * Chromatic finds a page's baseline by its file, `describe` and title, which a tag stays out of.
 */
export const PICTURED = { tag: "@pictured" };

/**
 * `test` from `@chromatic-com/playwright`, whose `chromaticSnapshot` fixture
 * takes the automatic snapshot as it is torn down. This fixture depends on it,
 * so Playwright tears it down first: the page's streamed content is showing,
 * and the nav in flow, by the time the snapshot is taken.
 */
export const test = base.extend<{ chromaticNavInFlow: void }>({
  // Off for the whole `real` project in its config, whatever a test there is marked.
  disableAutoSnapshot: async ({ disableAutoSnapshot }, provide, testInfo) => {
    await provide(disableAutoSnapshot || !testInfo.tags.includes(PICTURED.tag));
  },
  chromaticNavInFlow: [
    async ({ page, chromaticSnapshot, disableAutoSnapshot }, use, testInfo) => {
      void chromaticSnapshot;
      await use();
      if (disableAutoSnapshot) return;
      // A test that failed has already said why: a second failure here would only bury it.
      if (testInfo.status === testInfo.expectedStatus) await streamedContentShown(page);
      await navInFlow(page);
    },
    { auto: true },
  ],
});
