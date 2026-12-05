import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { ClubCourts } from "./club-courts";
import { CLUB_COURTS } from "./social-story-data";

const RIVERSIDE = { id: "00000000-0000-4000-8000-0000000000c1", name: "Riverside Tennis Club", courts: CLUB_COURTS };

const meta = {
  title: "Manage/ClubCourts",
  component: ClubCourts,
  args: { club: RIVERSIDE },
} satisfies Meta<typeof ClubCourts>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A club's courts on Manage (#352): each by number, surface and lights, court 6 closed. Its pencil opens it to change,
 * with Closed ticked; "Add a court" opens an empty one, with no Closed to tick.
 */
export const Courts: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole("heading", { name: "Courts (6)" })).toBeVisible();
    await expect(canvas.getAllByRole("listitem").map((item) => item.firstElementChild?.textContent)).toEqual([
      "Court 1 · Acrylic · Lights",
      "Court 2 · Acrylic · Lights",
      "Court 3 · Astro · Lights",
      "Court 4 · Astro · Lights",
      "Court 5 · Astro",
      "Court 6 · AstroClosed",
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "Change Court 6" }));
    const six = within(page.getByRole("dialog", { name: "Court 6" }));
    await expect(six.getByLabelText("Number")).toHaveValue(6);
    await expect(six.getByLabelText("Surface")).toHaveValue("Astro");
    await expect(six.getByRole("checkbox", { name: /Lights/ })).not.toBeChecked();
    await expect(six.getByRole("checkbox", { name: /Closed/ })).toBeChecked();
    await userEvent.click(six.getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Add a court to Riverside Tennis Club" }));
    const added = within(page.getByRole("dialog", { name: "Add a court" }));
    await expect(added.getByLabelText("Number")).toHaveValue(null);
    await expect(added.getByLabelText("Surface")).toHaveValue("Astro");
    await expect(added.queryByRole("checkbox", { name: /Closed/ })).toBeNull();
    await expect(added.getByRole("button", { name: "Add the court" })).toBeVisible();
  },
};

/** A club with no courts yet: its socials pick theirs from those added here. */
export const NoCourts: Story = {
  args: { club: { ...RIVERSIDE, courts: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Courts (0)" })).toBeVisible();
    await expect(canvas.getByText("None yet. Add the club's courts, and its socials pick theirs from them.")).toBeVisible();
  },
};
