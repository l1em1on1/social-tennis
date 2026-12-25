import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { ClubLeagues, LeagueRows } from "./club-leagues";

type ClubLeague = components["schemas"]["ClubLeague"];

const CLUB = { id: "00000000-0000-4000-8000-0000000000a1", canManage: true, canCreateLeagues: true };

/** A League of the Club's, usual but for these facts. */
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
/** Ended, with someone asking to join: it stays with the others, where its request shows. */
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

/** A Club's Leagues that still need its managers, an ended one with someone asking among them, and the link to the rest. */
export const StillToEnd: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Leagues (3)" })).toBeVisible();
    const asked = canvas.getByRole("link", { name: "Autumn Doubles" }).closest("li")!;
    await expect(asked).toHaveTextContent("Ended");
    await expect(asked).toHaveTextContent("1 asking");
    await expect(asked).not.toHaveTextContent("Started");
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

/** Someone who runs a League there but can't create one, whose Leagues have all ended: the link to them. */
export const RunsOnlyEnded: Story = {
  args: { club: { ...CLUB, canManage: false, canCreateLeagues: false }, leagues: [], endedCount: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("None running or still to start.")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Ended leagues (1)" })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: "New league" })).toBeNull();
  },
};

/** Someone who helps run the Club, runs no League there and can't create one: nothing. */
export const RunsNone: Story = {
  args: { club: { ...CLUB, canManage: false, canCreateLeagues: false }, leagues: [], endedCount: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading", { name: /^Leagues/ })).toBeNull();
  },
};

/** None ended yet: no link. */
export const NoneEnded: Story = {
  args: { endedCount: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("link", { name: /^Ended leagues/ })).toBeNull();
  },
};

/** The ended page's rows: "Ended", not "Started", on a League whose last Stage has closed. */
export const EndedRows: Story = {
  render: () => <LeagueRows leagues={[AUTUMN]} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Autumn Singles" })).toBeVisible();
    await expect(canvas.getByText("Ended")).toBeVisible();
    await expect(canvas.queryByText("Started")).toBeNull();
  },
};
