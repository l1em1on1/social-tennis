import type { Page } from "@playwright/test";

/** Records CSP violations from the first byte of every page. Init scripts run outside the page's CSP. */
export async function recordCspViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const violations: string[] = [];
    (window as unknown as { cspViolations: string[] }).cspViolations = violations;
    document.addEventListener("securitypolicyviolation", (event) => violations.push(event.effectiveDirective));
  });
}

/** The directives this page has broken so far, once `recordCspViolations` is on. */
export const cspViolations = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations);
