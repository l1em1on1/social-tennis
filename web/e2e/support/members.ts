import type { Page } from "@playwright/test";

/** It lists everyone the suite adds, a page at a time. */
export async function openMember(manager: Page, name: string): Promise<void> {
  await manager.goto(`/manage/clubs/${process.env.E2E_CLUB_ID}/members?q=${encodeURIComponent(name)}`);
}
