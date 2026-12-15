import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { LeagueWithdrawal } from "./league-withdrawal";
import { Card } from "./ui/card";

type PlayerLeague = components["schemas"]["PlayerLeague"];

/** A singles League under way, with this Player in Division 2 of Stage 1. */
const running: PlayerLeague = {
  id: "00000000-0000-4000-8000-000000000001",
  clubId: "00000000-0000-4000-8000-000000000002",
  clubName: "Riverside Tennis Club",
  timeZone: "Europe/London",
  name: "Winter Singles",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2026-12-01",
  endDate: "2027-03-31",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Manual",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
  divisionSize: 4,
  standingsMode: "Standard",
  participantCount: 8,
  joined: true,
  joinRequest: null,
  partnerName: null,
  partnerRequest: null,
  stage: { number: 1, startDate: "2026-12-01", endDate: "2026-12-31" },
  place: { division: 2, opponents: [{ teamId: "t2", names: ["Omar Ali"] }] },
  withdrawal: null,
  ended: false,
};

const meta = {
  title: "League/LeagueWithdrawal",
  component: LeagueWithdrawal,
  args: { league: running, playerId: "00000000-0000-4000-8000-000000000003" },
  decorators: [
    (Story) => (
      <Card title="Winter Singles">
        <Story />
      </Card>
    ),
  ],
} satisfies Meta<typeof LeagueWithdrawal>;
export default meta;
type Story = StoryObj<typeof meta>;

/** On the ladder: Ask to leave opens a sheet that says what follows, and only then asks. */
export const CanAsk: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask to leave" }));
    const sheet = within(canvas.getByRole("dialog", { name: "Leave Winter Singles?" }));
    await expect(sheet.getByText(/keep your place on the ladder until Stage 1 closes/)).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Ask to leave Winter Singles" })).toBeEnabled();
  },
};

/** In doubles the Team leaves together, and the sheet names the partner. */
export const DoublesCanAsk: Story = {
  args: { league: { ...running, type: "DoublesMix", partnerName: "Sam Cole" } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask to leave" }));
    await expect(canvas.getByText(/you and Sam Cole keep your place/)).toBeVisible();
  },
};

/** In Foursomes the sheet adds that the Manager names someone to take the place. */
export const FoursomesCanAsk: Story = {
  args: { league: { ...running, type: "Foursomes" } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask to leave" }));
    await expect(canvas.getByText(/so the Division stays 4/)).toBeVisible();
  },
};

/** Waiting on a Manager: when it was asked, and Take back. */
export const Pending: Story = {
  args: { league: { ...running, withdrawal: { status: "Pending", requestedAt: "2026-12-10T09:00:00Z", decidedAt: null } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Asked to leave")).toBeVisible();
    await expect(canvas.getByText(/You asked on 10 Dec 2026\. A manager decides\./)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Take back the request to leave Winter Singles" })).toBeEnabled();
    await expect(canvas.queryByRole("button", { name: "Ask to leave" })).toBeNull();
  },
};

/** Doubles: either partner may have asked, so it doesn't say which. */
export const PendingDoubles: Story = {
  args: {
    league: {
      ...running,
      type: "DoublesMix",
      partnerName: "Sam Lee",
      withdrawal: { status: "Pending", requestedAt: "2026-12-10T09:00:00Z", decidedAt: null },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You or Sam Lee asked on 10 Dec 2026\. A manager decides\./)).toBeVisible();
  },
};

/** A partner leaves at the close, as the one leaving reads it: only a manager takes it back. */
export const LeavingAtTheClose: Story = {
  args: {
    league: {
      ...running,
      type: "DoublesMix",
      partnerName: "Sam Lee",
      withdrawal: {
        status: "PartnerLeaving",
        requestedAt: "2026-12-10T09:00:00Z",
        decidedAt: "2026-12-11T18:00:00Z",
        playerId: "00000000-0000-4000-8000-000000000003",
      },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Leaving at the close")).toBeVisible();
    await expect(canvas.getByText(/You leave this league when Stage 1 closes\. Until then, you and Sam Lee play on/)).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** As the partner who stays reads it: a manager names their new partner. */
export const PartnerLeavingAtTheClose: Story = {
  args: {
    league: {
      ...running,
      type: "DoublesMix",
      partnerName: "Sam Lee",
      withdrawal: {
        status: "PartnerLeaving",
        requestedAt: "2026-12-10T09:00:00Z",
        decidedAt: "2026-12-11T18:00:00Z",
        playerId: "00000000-0000-4000-8000-000000000009",
      },
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(/Sam Lee leaves this league when Stage 1 closes, and a manager names your new partner by then/),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** A Manager said no: it says so, and the Player can still ask again. */
export const Declined: Story = {
  args: {
    league: { ...running, withdrawal: { status: "Declined", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/A manager kept you in on 11 Dec 2026/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Ask to leave" })).toBeEnabled();
  },
};

/** Withdrawn during the Stage: the place stays until the close, and nothing is left to ask. */
export const Withdrawn: Story = {
  args: {
    league: { ...running, withdrawal: { status: "Accepted", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Withdrawn")).toBeVisible();
    await expect(
      canvas.getByText(/You left this league on 11 Dec 2026\. Your place stays on the ladder until Stage 1 closes/),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** The day is the Club's: accepted at 23:30 UTC on a summer's 10th, it was the 11th in London already. */
export const WithdrawnLateInTheClubsDay: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    league: { ...running, withdrawal: { status: "Accepted", requestedAt: "2026-07-09T09:00:00Z", decidedAt: "2026-07-10T23:30:00Z" } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You left this league on 11 Jul 2026\./)).toBeVisible();
  },
};

/** After the close took the Team off the ladder: only that it left, and that its results stay. */
export const WithdrawnAfterTheClose: Story = {
  args: {
    league: {
      ...running,
      stage: { number: 2, startDate: "2027-01-01", endDate: "2027-01-31" },
      place: null,
      withdrawal: { status: "Accepted", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You left this league on 11 Dec 2026\. Results you've played stay\./)).toBeVisible();
  },
};

/** Before the start there's no ladder to leave: nothing shows (a Manager takes a Player out). */
export const NotStarted: Story = {
  args: { league: { ...running, stage: null, place: null } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Ask to leave" })).toBeNull();
  },
};

/** The League has ended: its last Stage's place is still there, but there's nothing to leave. */
export const Ended: Story = {
  args: { league: { ...running, ended: true } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Ask to leave" })).toBeNull();
  },
};

/** Withdrawn in the last Stage, after it closed: no "until Stage 1 closes", only that results stay. */
export const WithdrawnInAnEndedLeague: Story = {
  args: {
    league: {
      ...running,
      ended: true,
      withdrawal: { status: "Accepted", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You left this league on 11 Dec 2026\. Results you've played stay\./)).toBeVisible();
    await expect(canvas.queryByText(/until Stage 1 closes/)).toBeNull();
  },
};
