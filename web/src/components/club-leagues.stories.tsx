import { endedLeaguesHref } from "@/lib/club";
import { clubEventWords } from "@/words/club-events";
import { leagueWords } from "@/words/leagues";
import { navigationWords } from "@/words/navigation";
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
  ended: false,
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
  ended: true,
});
const ASKED = league(4, {
  name: "Autumn Doubles",
  startDate: "2026-10-01",
  endDate: "2026-10-31",
  stage: { number: 1, startDate: "2026-10-01", endDate: "2026-10-31" },
  ended: true,
  pendingRequestCount: 1,
});

const meta = {
  title: "Manage/ClubLeagues",
  component: ClubLeagues,
  args: { club: CLUB, leagues: [WINTER, SUMMER, ASKED], endedCount: 1 },
} satisfies Meta<typeof ClubLeagues>;
export default meta;
type Story = StoryObj<typeof meta>;

export const StillToEnd: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: `${navigationWords.leagues} (3)` })).toBeVisible();
    const asked = canvas.getByRole("link", { name: "Autumn Doubles" }).closest("li")!;
    await expect(asked).toHaveTextContent(leagueWords.ended);
    await expect(asked).toHaveTextContent(clubEventWords.asking(1));
    await expect(asked).not.toHaveTextContent(clubEventWords.started);
    await expect(canvas.getByRole("link", { name: `${clubEventWords.endedLeagues} (1)` })).toHaveAttribute(
      "href",
      `/manage/clubs/${CLUB.id}/ended-leagues`,
    );
  },
};

export const AllEnded: Story = {
  args: { leagues: [], endedCount: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(clubEventWords.noActiveLeagues)).toBeVisible();
    await expect(canvas.getByRole("link", { name: `${clubEventWords.endedLeagues} (3)` })).toBeVisible();
  },
};

export const RunsOnlyEnded: Story = {
  args: { club: { ...CLUB, canManage: false, canCreateLeagues: false }, leagues: [], endedCount: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(clubEventWords.noActiveLeagues)).toBeVisible();
    await expect(canvas.getByRole("link", { name: `${clubEventWords.endedLeagues} (1)` })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: clubEventWords.newLeague })).toBeNull();
  },
};

export const RunsNone: Story = {
  args: { club: { ...CLUB, canManage: false, canCreateLeagues: false }, leagues: [], endedCount: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull();
  },
};

export const NoneEnded: Story = {
  args: { endedCount: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.queryAllByRole("link").map((link) => link.getAttribute("href"))).not.toContain(endedLeaguesHref(CLUB.id));
  },
};

export const EndedRows: Story = {
  render: () => <LeagueRows leagues={[AUTUMN]} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Autumn Singles" })).toBeVisible();
    await expect(canvas.getByText(leagueWords.ended)).toBeVisible();
    await expect(canvas.queryByText(clubEventWords.started)).toBeNull();
  },
};
