import { navigationWords } from "@/words/navigation";
import type { Page, Locator } from "@playwright/test";

export const mainNav = (page: Page): Locator => page.getByRole("navigation", { name: navigationWords.main });

export const playerLinks = [navigationWords.home, navigationWords.leagues, navigationWords.socials, navigationWords.profiles];
export const managerLinks = [...playerLinks, navigationWords.manage];
export const adminLinks = [...managerLinks, navigationWords.admin];
