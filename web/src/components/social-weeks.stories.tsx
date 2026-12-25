import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { comingUp } from "@/lib/social";
import { courtsOf } from "./social-story-data";
import { SocialWeeks } from "./social-weeks";

type Week = components["schemas"]["SocialSessionSummary"];

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";

/** A week of the Social, usual but for these facts of its `own`. */
const week = (date: string, status: Week["status"], own: Partial<Week> = {}): Week => ({
  date,
  startTime: "19:00:00",
  endTime: "21:00:00",
  courts: courtsOf(3, 4),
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
      week("2026-11-26", "Open", { courts: courtsOf(3), changed: true, note: "Just court 3 this week." }),
      week("2026-12-03", "Cancelled", { note: "Off for the club's Christmas party." }),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Upcoming"),
    ],
    total: 4,
    empty: "None: the social has no weeks left.",
  },
} satisfies Meta<typeof SocialWeeks>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Its weeks to come, four weeks ahead, on one page: each opens its own page, says its times and courts, what it
 * changed, and how it stands.
 */
export const ToCome: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Weeks to come (4)" })).toBeVisible();
    const rows = within(canvas.getByRole("list", { name: "Weeks to come" })).getAllByRole("listitem");
    await expect(rows).toHaveLength(4);
    await expect(rows[0]).toHaveTextContent("Thu 26 Nov 2026");
    await expect(rows[0]).toHaveTextContent("19:00–21:00 · 1 courtChanged, with a note");
    await expect(rows[0]).toHaveTextContent("Open");
    await expect(rows[1]).toHaveTextContent("Cancelled");
    await expect(rows[2]).toHaveTextContent("Not open yet");
    await expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", `/manage/socials/${SOCIAL_ID}/weeks/2026-11-26`);
    await expect(canvas.queryByRole("navigation")).toBeNull();
  },
};

/** Past weeks, played or cancelled, a page at a time. */
export const Past: Story = {
  args: {
    title: "Past weeks",
    weeks: [week("2026-11-19", "Ended"), week("2026-11-12", "Cancelled"), week("2026-11-05", "Ended")],
    total: 13,
    offset: 10,
    previousHref: `/manage/socials/${SOCIAL_ID}`,
  },
  play: async ({ canvas }) => {
    await expect(within(canvas.getByRole("list", { name: "Past weeks" })).getAllByRole("listitem")[0]).toHaveTextContent("Played");
    await expect(canvas.getByText("11–13 of 13")).toBeVisible();
    await expect(canvas.getByRole("navigation", { name: "Pages of past weeks" })).toBeVisible();
  },
};

/**
 * Coming up, as a member sees it: the open week and the one played after it, with the weeks off before them. Each
 * opens the page where they reply. The weeks further off, not open yet, aren't there, nor is a count.
 */
export const ComingUp: Story = {
  args: {
    basePath: `/socials/${SOCIAL_ID}`,
    title: "Coming up",
    weeks: comingUp([
      week("2026-12-17", "Cancelled"),
      week("2026-12-24", "Cancelled", { note: "Off for Christmas." }),
      week("2026-12-31", "Open"),
      week("2027-01-07", "Upcoming"),
      week("2027-01-14", "Upcoming"),
    ]),
    total: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Coming up" })).toBeVisible();
    const rows = within(canvas.getByRole("list", { name: "Coming up" })).getAllByRole("listitem");
    await expect(rows.map((row) => within(row).getByRole("link").getAttribute("href"))).toEqual(
      ["2026-12-17", "2026-12-24", "2026-12-31", "2027-01-07"].map((date) => `/socials/${SOCIAL_ID}/weeks/${date}`),
    );
    await expect(rows[2]).toHaveTextContent("Open");
  },
};

/** A week off after the open one: the week played after it shows too, so members see their next game. */
export const ComingUpAWeekOffBetween: Story = {
  args: {
    basePath: `/socials/${SOCIAL_ID}`,
    title: "Coming up",
    weeks: comingUp([
      week("2026-11-26", "Open"),
      week("2026-12-03", "Cancelled", { note: "Off for the club's Christmas party." }),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Upcoming"),
    ]),
    total: undefined,
  },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: "Coming up" })).getAllByRole("listitem");
    await expect(rows).toHaveLength(3);
    await expect(rows[1]).toHaveTextContent("Cancelled");
    await expect(rows[2]).toHaveTextContent("Thu 10 Dec 2026");
    await expect(rows[2]).toHaveTextContent("Not open yet");
  },
};

/** On the night: tonight's week and the next, and a later one its managers opened early, which members can reply to. */
export const ComingUpOnTheNight: Story = {
  args: {
    basePath: `/socials/${SOCIAL_ID}`,
    title: "Coming up",
    weeks: comingUp([
      week("2026-11-26", "Started"),
      week("2026-12-03", "Upcoming"),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Open"),
    ]),
    total: undefined,
  },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: "Coming up" })).getAllByRole("listitem");
    await expect(rows).toHaveLength(3);
    await expect(rows[0]).toHaveTextContent("Under way");
    await expect(rows[1]).toHaveTextContent("Thu 3 Dec 2026");
    await expect(rows[2]).toHaveTextContent("Thu 17 Dec 2026");
  },
};

export const NoneYet: Story = {
  args: { title: "Past weeks", weeks: [], total: 0, empty: "None yet: its first week is still to come." },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("None yet: its first week is still to come.")).toBeVisible();
  },
};
