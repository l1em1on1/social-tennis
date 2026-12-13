import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { ClubLeagues, LeagueRows } from "./club-leagues";

type ClubLeague = components["schemas"]["ClubLeague"];

const CLUB = { id: "00000000-0000-4000-8000-0000000000a1", canManage: true, canCreateLeagues: true };

const league = (n: number, facts: Partial<ClubLeague>): ClubLeague => ({
  id: `00000000-0000-4000-8000-00000000006${n}`,
  name: "Winter Singles",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2027-01-04",
  endDate: "2027-03-28",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Automatic",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
  divisionSize: null,
  standingsMode: null,
  participantCount: 8,
  pendingRequestCount: 0,
  stage: null,
  ...facts,
});

const WINTER = league(1, { pendingRequestCount: 2 });
const SUMMER = league(2, {
  name: "Summer Ladder",
  startDate: "2026-06-01",
  endDate: "2026-12-31",
  stage: { number: 6, startDate: "2026-11-01", endDate: "2026-11-30" },
});
const AUTUMN = league(3, {
  name: "Autumn Singles",
  startDate: "2026-10-01",
  endDate: "2026-10-31",
  stage: { number: 1, startDate: "2026-10-01", endDate: "2026-10-31" },
});

const meta = {
  title: "Manage/ClubLeagues",
  component: ClubLeagues,
  args: { club: CLUB, leagues: [WINTER, SUMMER], endedCount: 1 },
} satisfies Meta<typeof ClubLeagues>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's Leagues still to end, and the link to the one that has. */
export const StillToEnd: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Leagues (2)" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Ended leagues (1)" })).toHaveAttribute("href", `/manage/clubs/${CLUB.id}/ended-leagues`);
  },
};

/** Every League has ended: none to list, and the link to them. */
export const AllEnded: Story = {
  args: { leagues: [], endedCount: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("None running or still to start.")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Ended leagues (3)" })).toBeVisible();
  },
};

/** None ended yet: no link. */
export const NoneEnded: Story = {
  args: { endedCount: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("link", { name: /^Ended leagues/ })).toBeNull();
  },
};

/** The ended page's rows: no "Started" on a League whose last Stage has closed. */
export const EndedRows: Story = {
  render: () => <LeagueRows leagues={[AUTUMN]} ended />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Autumn Singles" })).toBeVisible();
    await expect(canvas.queryByText("Started")).toBeNull();
  },
};
