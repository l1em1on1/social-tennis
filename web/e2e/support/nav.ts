import type { Page, Locator } from "@playwright/test";

/** The app's main navigation: the tabs on a phone, the bar across the top from md. */
export const mainNav = (page: Page): Locator => page.getByRole("navigation", { name: "Main" });
