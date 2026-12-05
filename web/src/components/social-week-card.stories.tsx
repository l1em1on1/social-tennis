import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { SocialWeekCard } from "./social-week-card";
import { courtsOf } from "./social-story-data";

const meta = {
  title: "Socials/SocialWeekCard",
  component: SocialWeekCard,
  args: {
    week: {
      date: "2026-11-26",
      startTime: "19:00:00",
      endTime: "21:00:00",
      courts: courtsOf(3),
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

/** The open week, as members see it (#15): changed for itself, with a note, and nothing of its managers'. */
export const OpenAndChanged: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Open")).toBeVisible();
    await expect(canvas.getByText("19:00–21:00, 4 rounds of 30 minutes")).toBeVisible();
    await expect(canvas.getByText("This week has changed some of the social's settings for itself.")).toBeVisible();
    await expect(canvas.getByText("Just court 3 this week: the juniors have the rest.")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** A week that's off, as members see it (#15 PR 4b): the week and its note. */
export const Cancelled: Story = {
  args: {
    week: { ...meta.args.week, status: "Cancelled", changed: false, note: "Off for the club's Christmas party." },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Cancelled")).toBeVisible();
    await expect(canvas.getByText("Off for the club's Christmas party.")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};
