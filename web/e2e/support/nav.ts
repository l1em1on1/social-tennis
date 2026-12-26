import type { Page, Locator } from "@playwright/test";

export const mainNav = (page: Page): Locator => page.getByRole("navigation", { name: "Main" });
