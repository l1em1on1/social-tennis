import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { SocialWeekCard } from "./social-week-card";

const meta = {
  title: "Socials/SocialWeekCard",
  component: SocialWeekCard,
  args: {
    socialId: "00000000-0000-4000-8000-000000000051",
    ended: false,
    week: {
      date: "2026-11-26",
      startTime: "19:00:00",
      endTime: "21:00:00",
      courts: 1,
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      roundMinutes: 30,
      keepScores: false,
      note: "Just court 3 this week: the juniors have the rest.",
      status: "Open",
      changed: true,
    },
  },
} satisfies Meta<typeof SocialWeekCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The open week (#15): changed for itself, with a note, and what its manager can do now. */
export const OpenAndChanged: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Open")).toBeVisible();
    await expect(canvas.getByText("19:00–21:00, 4 rounds of 30 minutes")).toBeVisible();
    await expect(canvas.getByText("This week has changed some of the social's settings for itself.")).toBeVisible();
    await expect(canvas.getByText("Just court 3 this week: the juniors have the rest.")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Cancel this week" })).toBeVisible();
  },
};

/** A week of an ended Social: as it was, with nothing to do. */
export const SocialEnded: Story = {
  args: { ended: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("The social has ended, so this week stays as it is.")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};
