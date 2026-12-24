import { expect, type Page } from "@playwright/test";

/**
 * The Club Manage opens at and its join link, as its Manager copies it, turned
 * on if it's off. Turning on keeps a link that's on, so the tests sharing this
 * Club share its link; none of them resets it or turns it off. Returns the
 * link's path, since each project serves the app at its own address.
 */
export async function sharedJoinLink(manager: Page): Promise<{ path: string; clubName: string }> {
  await manager.goto("/manage");
  const clubName = (await manager.getByRole("heading", { level: 2 }).textContent()) ?? "";
  const section = manager.getByRole("region", { name: "Join link" });
  const joinLink = section.getByRole("switch", { name: "People can ask to join with a link" });
  if (!(await joinLink.isChecked())) {
    await joinLink.click();
  }
  const field = section.getByLabel(`Link to ask to join ${clubName}`);
  await expect(field).toBeVisible();
  return { path: new URL(await field.inputValue()).pathname, clubName };
}
