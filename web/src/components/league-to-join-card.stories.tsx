import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { RUNNING_LEAGUE } from "./league-story-data";
import { LeagueToJoinCard } from "./league-to-join-card";

const TO_JOIN = { ...RUNNING_LEAGUE, joined: false, stage: null, place: null };
const DOUBLES = { ...TO_JOIN, name: "Winter Doubles", type: "DoublesMix" as const };

const meta = {
  title: "League/LeagueToJoinCard",
  component: LeagueToJoinCard,
  args: { league: TO_JOIN, playerId: "00000000-0000-4000-8000-000000000003" },
} satisfies Meta<typeof LeagueToJoinCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** How it's played, to decide by, then asking. */
export const CanAsk: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Winter Singles" })).toHaveTextContent("Divisions of 4");
    await expect(canvas.getByRole("button", { name: "Ask to join Winter Singles" })).toBeEnabled();
  },
};

/** Doubles: they may name a partner. */
export const WithAPartner: Story = {
  args: { league: { ...DOUBLES, partnerCandidates: [{ playerId: "00000000-0000-4000-8000-000000000009", name: "Sam Cole" }] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("combobox", { name: "Partner (optional)" })).toBeVisible();
  },
};

export const AlreadyStarted: Story = {
  args: { league: { ...RUNNING_LEAGUE, joined: false, place: null } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Already started: if you join now, you wait/)).toBeVisible();
  },
};

/** Waiting on a manager. */
export const Asked: Story = {
  args: {
    league: {
      ...DOUBLES,
      joinRequest: { status: "Pending", requestedAt: "2026-12-10T09:00:00Z", decidedAt: null, partnerName: "Sam Cole" },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You asked with Sam Cole on 10 Dec 2026/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Take back the request to join Winter Doubles" })).toBeEnabled();
  },
};

export const NotAccepted: Story = {
  args: {
    league: {
      ...TO_JOIN,
      joinRequest: { status: "Rejected", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z", partnerName: null },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not accepted")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** Someone asked for the two of them. */
export const NamedAsPartner: Story = {
  args: {
    league: {
      ...DOUBLES,
      partnerRequest: { playerId: "00000000-0000-4000-8000-000000000009", name: "Sam Cole", requestedAt: "2026-12-10T09:00:00Z" },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Sam Cole asked to join with you as partners/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Take back Sam Cole's request to join Winter Doubles with you" })).toBeEnabled();
  },
};
