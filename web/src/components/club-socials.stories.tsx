import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { ClubSocials } from "./club-socials";
import { courtsOf } from "./social-story-data";

type ClubSocial = components["schemas"]["ClubSocial"];

/** A Social's next week, on this date and as it stands. */
const week = (
  date: string,
  status: components["schemas"]["SocialSessionStatus"],
  courts = courtsOf(3, 4),
): NonNullable<ClubSocial["nextSession"]> => ({
  date,
  startTime: "19:00:00",
  endTime: "21:00:00",
  courts,
  format: "FullRedraw",
  riverStart: null,
  singles: "Allowed",
  roundMinutes: 30,
  keepScores: false,
  note: null,
  status,
  changed: false,
});

/** A Social of the Club's, usual but for these facts. */
const social = (n: number, facts: Partial<ClubSocial>): ClubSocial => ({
  id: `00000000-0000-4000-8000-00000000005${n}`,
  name: "Thursday Club Night",
  weekday: "Thursday",
  startTime: "19:00:00",
  endTime: "21:00:00",
  courts: courtsOf(3, 4),
  format: "FullRedraw",
  riverStart: null,
  singles: "Allowed",
  minLevel: null,
  maxLevel: null,
  gender: null,
  invitationOnly: false,
  keepScores: false,
  endedAt: null,
  nextSession: week("2026-11-26", "Open", courtsOf(3)),
  canManage: true,
  ...facts,
});

const SOCIALS = [
  social(1, {}),
  social(2, {
    name: "Friday Mornings",
    weekday: "Friday",
    startTime: "10:00:00",
    endTime: "12:00:00",
    minLevel: 2,
    maxLevel: 4,
    gender: "Female",
    nextSession: week("2026-11-20", "Started"),
  }),
  social(3, { name: "Summer Evenings", weekday: "Wednesday", endedAt: "2026-09-30T19:30:00Z", nextSession: null }),
];

const meta = {
  title: "Manage/ClubSocials",
  component: ClubSocials,
  args: { club: { id: "00000000-0000-4000-8000-000000000001", canManage: true, canCreateSocials: true, socials: SOCIALS } },
} satisfies Meta<typeof ClubSocials>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's manager runs every Social: each with its night, who it's for and its next week; an ended one last. */
export const ClubManager: Story = {
  play: async ({ canvas }) => {
    const rows = canvas.getAllByRole("listitem");
    await expect(rows).toHaveLength(3);
    await expect(rows[0]).toHaveTextContent("Thursdays, 19:00–21:00 · Anyone");
    await expect(rows[0]).toHaveTextContent("Next: 26 Nov 2026 · 1 court");
    await expect(within(rows[1]).getByText("Under way")).toBeVisible();
    await expect(rows[1]).toHaveTextContent("Levels 2–4 · Women");
    await expect(within(rows[2]).getByText("Ended")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "New social" })).toBeVisible();
  },
};

/** An invitation-only Social says it's for those invited, whatever its limits. */
export const InvitationOnly: Story = {
  args: {
    club: {
      id: "00000000-0000-4000-8000-000000000001",
      canManage: true,
      canCreateSocials: true,
      socials: [social(4, { name: "Members' Mix-in", weekday: "Tuesday", minLevel: 3, maxLevel: 5, invitationOnly: true })],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent("Tuesdays, 19:00–21:00 · Invited members");
  },
};

/** A Social manager sees the Socials they run, and none of the others. */
export const SocialManager: Story = {
  args: {
    club: {
      id: "00000000-0000-4000-8000-000000000001",
      canManage: false,
      canCreateSocials: true,
      socials: SOCIALS.map((each, index) => ({ ...each, canManage: index === 1 })),
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Socials (1)" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Friday Mornings" })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: "Thursday Club Night" })).toBeNull();
  },
};

/** One who hasn't created or been given one yet. */
export const NoneYet: Story = {
  args: { club: { id: "00000000-0000-4000-8000-000000000001", canManage: false, canCreateSocials: true, socials: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("You don't run a social here yet.")).toBeVisible();
  },
};
