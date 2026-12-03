import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { SocialWeeks } from "./social-weeks";

type Week = components["schemas"]["SocialSessionSummary"];

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";

const week = (date: string, status: Week["status"], own: Partial<Week> = {}): Week => ({
  date,
  startTime: "19:00:00",
  endTime: "21:00:00",
  courts: 2,
  format: "FullRedraw",
  riverStart: null,
  singles: "Allowed",
  roundMinutes: 30,
  keepScores: false,
  note: null,
  status,
  changed: false,
  ...own,
});

const meta = {
  title: "Socials/SocialWeeks",
  component: SocialWeeks,
  args: {
    basePath: `/manage/socials/${SOCIAL_ID}`,
    title: "Weeks to come",
    weeks: [
      week("2026-11-26", "Open", { courts: 1, changed: true, note: "Just court 3 this week." }),
      week("2026-12-03", "Cancelled", { note: "Off for the club's Christmas party." }),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Upcoming"),
    ],
    total: 52,
    offset: 0,
    empty: "None: the social has no weeks left.",
    nextHref: `/manage/socials/${SOCIAL_ID}?upcoming=10`,
  },
} satisfies Meta<typeof SocialWeeks>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Its weeks to come (#15): each opens its own page, says its times and courts, what it changed, and how it stands. */
export const ToCome: Story = {
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: "Weeks to come" })).getAllByRole("link");
    await expect(rows).toHaveLength(4);
    await expect(rows[0]).toHaveTextContent("Thu 26 Nov 2026");
    await expect(rows[0]).toHaveTextContent("19:00–21:00 · 1 court · changed · a note");
    await expect(rows[0]).toHaveTextContent("Open");
    await expect(rows[1]).toHaveTextContent("Cancelled");
    await expect(rows[2]).toHaveTextContent("Not open yet");
    await expect(rows[0]).toHaveAttribute("href", `/manage/socials/${SOCIAL_ID}/weeks/2026-11-26`);
    await expect(canvas.getByRole("navigation", { name: "Pages of weeks to come" })).toBeVisible();
  },
};

/** Past weeks: played, or cancelled. */
export const Past: Story = {
  args: {
    title: "Past weeks",
    weeks: [week("2026-11-19", "Ended"), week("2026-11-12", "Cancelled"), week("2026-11-05", "Ended")],
    total: 3,
    nextHref: undefined,
  },
  play: async ({ canvas }) => {
    await expect(within(canvas.getByRole("list", { name: "Past weeks" })).getAllByRole("link")[0]).toHaveTextContent("Played");
    await expect(canvas.queryByRole("navigation")).toBeNull();
  },
};

/** A member's (#15 PR 4b): each week opens the page where they reply. */
export const ForMembers: Story = {
  args: { basePath: `/socials/${SOCIAL_ID}`, nextHref: `/socials/${SOCIAL_ID}?upcoming=10` },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: "Weeks to come" })).getAllByRole("link");
    await expect(rows[0]).toHaveAttribute("href", `/socials/${SOCIAL_ID}/weeks/2026-11-26`);
  },
};

/** None yet. */
export const NoneYet: Story = {
  args: { title: "Past weeks", weeks: [], total: 0, empty: "None yet: its first week is still to come.", nextHref: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("None yet: its first week is still to come.")).toBeVisible();
  },
};
