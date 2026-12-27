import type { Locator, Page } from "@playwright/test";
import { scoreFormWords } from "@/words/score-entry";

/** A Side's games in a one-set Game, on the score form. */
export const gamesOf = (page: Page, side: string): Locator =>
  page.getByRole("group", { name: scoreFormWords.set.games({ set: scoreFormWords.set.only, side }) });
