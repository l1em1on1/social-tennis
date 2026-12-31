import { pagerWords } from "@/words/controls";
import { socialWords } from "@/words/socials";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { comingUp } from "@/lib/social";
import { courtsOf } from "./social-story-data";
import { SocialWeeks } from "./social-weeks";

type Week = components["schemas"]["SocialSessionSummary"];

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";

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
    title: socialWords.future,
    weeks: [
      week("2026-11-26", "Open", { courts: courtsOf(3), changed: true, note: "Just court 3 this week." }),
      week("2026-12-03", "Cancelled", { note: "Off for the club's Christmas party." }),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Upcoming"),
    ],
    total: 4,
    empty: socialWords.noFuture,
  },
} satisfies Meta<typeof SocialWeeks>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ToCome: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: `${socialWords.future} (4)` })).toBeVisible();
    const rows = within(canvas.getByRole("list", { name: socialWords.future })).getAllByRole("listitem");
    await expect(rows).toHaveLength(4);
    await expect(rows[0]).toHaveTextContent("Thu 26 Nov 2026");
    await expect(rows[0]).toHaveTextContent(`19:00–21:00 · 1 court${socialWords.changedWithNote}`);
    await expect(rows[0]).toHaveTextContent(socialWords.status.Open);
    await expect(rows[1]).toHaveTextContent(socialWords.status.Cancelled);
    await expect(rows[2]).toHaveTextContent(socialWords.status.Upcoming);
    await expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", `/manage/socials/${SOCIAL_ID}/weeks/2026-11-26`);
    await expect(canvas.queryByRole("navigation")).toBeNull();
  },
};

export const Past: Story = {
  args: {
    title: socialWords.past,
    weeks: [week("2026-11-19", "Ended"), week("2026-11-12", "Cancelled"), week("2026-11-05", "Ended")],
    total: 13,
    offset: 10,
    previousHref: `/manage/socials/${SOCIAL_ID}`,
  },
  play: async ({ canvas }) => {
    await expect(within(canvas.getByRole("list", { name: socialWords.past })).getAllByRole("listitem")[0]).toHaveTextContent(
      socialWords.status.Ended,
    );
    await expect(canvas.getByText("11–13 of 13")).toBeVisible();
    await expect(canvas.getByRole("navigation", { name: pagerWords.label("past weeks") })).toBeVisible();
  },
};

export const ComingUp: Story = {
  args: {
    basePath: `/socials/${SOCIAL_ID}`,
    title: socialWords.coming,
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
    await expect(canvas.getByRole("heading", { name: socialWords.coming })).toBeVisible();
    const rows = within(canvas.getByRole("list", { name: socialWords.coming })).getAllByRole("listitem");
    await expect(rows.map((row) => within(row).getByRole("link").getAttribute("href"))).toEqual(
      ["2026-12-17", "2026-12-24", "2026-12-31", "2027-01-07"].map((date) => `/socials/${SOCIAL_ID}/weeks/${date}`),
    );
    await expect(rows[2]).toHaveTextContent(socialWords.status.Open);
  },
};

export const ComingUpAWeekOffBetween: Story = {
  args: {
    basePath: `/socials/${SOCIAL_ID}`,
    title: socialWords.coming,
    weeks: comingUp([
      week("2026-11-26", "Open"),
      week("2026-12-03", "Cancelled", { note: "Off for the club's Christmas party." }),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Upcoming"),
    ]),
    total: undefined,
  },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: socialWords.coming })).getAllByRole("listitem");
    await expect(rows).toHaveLength(3);
    await expect(rows[1]).toHaveTextContent(socialWords.status.Cancelled);
    await expect(rows[2]).toHaveTextContent("Thu 10 Dec 2026");
    await expect(rows[2]).toHaveTextContent(socialWords.status.Upcoming);
  },
};

export const ComingUpOnTheNight: Story = {
  args: {
    basePath: `/socials/${SOCIAL_ID}`,
    title: socialWords.coming,
    weeks: comingUp([
      week("2026-11-26", "Started"),
      week("2026-12-03", "Upcoming"),
      week("2026-12-10", "Upcoming"),
      week("2026-12-17", "Open"),
    ]),
    total: undefined,
  },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: socialWords.coming })).getAllByRole("listitem");
    await expect(rows).toHaveLength(3);
    await expect(rows[0]).toHaveTextContent(socialWords.status.Started);
    await expect(rows[1]).toHaveTextContent("Thu 3 Dec 2026");
    await expect(rows[2]).toHaveTextContent("Thu 17 Dec 2026");
  },
};

export const NoneYet: Story = {
  args: { title: socialWords.past, weeks: [], total: 0, empty: socialWords.noPast },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialWords.noPast)).toBeVisible();
  },
};
