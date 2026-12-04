import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialWeekActions } from "./social-week-actions";

const meta = {
  title: "Socials/SocialWeekActions",
  component: SocialWeekActions,
  args: { socialId: "00000000-0000-4000-8000-000000000051", date: "2026-12-10", status: "Upcoming", ended: false },
} satisfies Meta<typeof SocialWeekActions>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A week to come, not open yet (#15): open it early, change it, or cancel it, behind a sheet. */
export const NotOpenYet: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("button", { name: "Open it early" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Change this week" })).toHaveAttribute(
      "href",
      "/manage/socials/00000000-0000-4000-8000-000000000051/weeks/2026-12-10/edit",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Cancel this week" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Cancel this week?" });
    await expect(sheet).toHaveTextContent("its list stays as it was, in case you bring it back");
    await expect(within(sheet).getByRole("button", { name: "Cancel the week" })).toBeVisible();
  },
};

/** The open week: no opening it again. */
export const Open: Story = {
  args: { status: "Open" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Open it early" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Cancel this week" })).toBeVisible();
  },
};

/** A cancelled week: bring it back, list and all. */
export const Cancelled: Story = {
  args: { status: "Cancelled" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Bring it back" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Cancel this week" })).toBeNull();
  },
};

/** Under way: its settings stay, and replies are closed, but its managers still change the list, on the night (#120). */
export const UnderWay: Story = {
  args: { status: "Started" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("It's under way, so replies are closed. You can still sort the list, add to it or take anyone off below."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

/** Under way with a draw (#16): names in the draw can still be swapped on the night, and the list changed (#120). */
export const UnderWayWithADraw: Story = {
  args: { status: "Started", drawn: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("It's under way, so replies are closed. You can still swap names in the draw, and change the list below."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};
