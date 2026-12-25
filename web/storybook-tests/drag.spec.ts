import { expect, test, type Page, type Locator } from "@playwright/test";

/**
 * Drags one after another on the Social list's story, by real input: a mouse, then a finger held through Chrome's
 * DevTools protocol. Not in the story's play: user-event's synthetic pointer events didn't finish a drop. A story's
 * save never ends, as a slow one on a club's wifi doesn't for a while, and a drag must still drop while one's going.
 * The e2e drags save at once, so they can't hold a save open as this does.
 */
test.use({ isMobile: true, hasTouch: true });

/** A name's toggle on the list, heard as the name, then its place. */
const toggle = (page: Page, name: string): Locator => page.getByRole("button", { name: new RegExp(`^${name}, place \\d`) });

/** Every name on the list, in order, each the button that drags it. */
const toggles = (page: Page): Locator => page.getByRole("list", { name: "On the list" }).getByRole("button", { name: /, place \d/ });

test("the Social list takes drag after drag while its saves are still going", async ({ page }) => {
  await page.goto("/iframe.html?id=socials-sociallistplanner--drag-the-whole-name&viewMode=story");
  await expect(toggle(page, "Jo Bennett")).toBeVisible();
  await page.getByRole("list", { name: "On the list" }).evaluate((list) => list.scrollIntoView({ block: "center" }));
  /**
   * A drop: the list says where the name went, and nothing's left lifted or gliding into place (dnd kit starts no drag
   * until its drop animation ends).
   */
  const dropped = async (said: string): Promise<void> => {
    await expect(page.getByRole("status")).toHaveText(said);
    await expect(page.locator("[data-dnd-dragging], [data-dnd-dropping]")).toHaveCount(0);
  };

  /** Drags one name onto another with a mouse. */
  const mouseDrag = async (name: string, onto: string): Promise<void> => {
    const from = (await toggle(page, name).boundingBox())!;
    const to = (await toggle(page, onto).boundingBox())!;
    const x = from.x + from.width / 2;
    await page.mouse.move(x, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, from.y + from.height / 2 - 10, { steps: 5 });
    await page.mouse.move(x, to.y + 4, { steps: 20 });
    await page.mouse.up();
  };

  await mouseDrag("Alex Morgan", "Jo Bennett");
  await dropped("Alex Morgan moved up to place 1, playing.");
  // The second drag, the first's save still going: it drops, where it was let go.
  await mouseDrag("Ella Grant", "Jo Bennett");
  await dropped("Ella Grant moved up to place 2, playing.");

  // And a finger after them: held a moment on Chris's name, then moved up to third.
  const touch = await page.context().newCDPSession(page);
  /** Sends one touch event, at this point of the page. */
  const touchAt = async (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number): Promise<void> => {
    await touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  };
  const finger = (await toggle(page, "Chris Lee").boundingBox())!;
  const third = (await toggle(page, "Jo Bennett").boundingBox())!;
  const x = finger.x + finger.width / 2;
  const y = finger.y + finger.height / 2;
  await touchAt("touchStart", x, y);
  await page.waitForTimeout(400);
  for (let step = 1; step <= 20; step++) await touchAt("touchMove", x, y + ((third.y + 4 - y) * step) / 20);
  await touchAt("touchEnd", x, third.y + 4);
  await dropped("Chris Lee moved up to place 3, playing.");

  await expect(toggles(page)).toHaveText(
    ["Alex Morgan", "Ella Grant", "Chris Lee", "Jo Bennett", "Nia Brooks", "Pat Visitor"].map((name) => new RegExp(name)),
  );
});
