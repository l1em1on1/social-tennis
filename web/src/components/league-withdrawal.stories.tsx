import { withdrawalWords } from "@/words/league-withdrawal";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { RUNNING_LEAGUE as running } from "./league-story-data";
import { LeaveLeague, WithdrawalState } from "./league-withdrawal";
import { Card } from "./ui/card";

const meta = {
  title: "League/LeagueWithdrawal",
  component: LeaveLeague,
  args: { league: running, playerId: "00000000-0000-4000-8000-000000000003" },
  render: (args) => (
    <Card title="Winter Singles">
      <div className="flex flex-col items-start gap-3">
        <WithdrawalState {...args} />
        <LeaveLeague {...args} />
      </div>
    </Card>
  ),
} satisfies Meta<typeof LeaveLeague>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CanAsk: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: withdrawalWords.ask }));
    const sheet = within(canvas.getByRole("dialog", { name: withdrawalWords.title("Winter Singles") }));
    await expect(sheet.getByText(/keep your place on the ladder until Stage 1 closes/)).toBeVisible();
    await expect(sheet.getByRole("button", { name: withdrawalWords.askLabel("Winter Singles") })).toBeEnabled();
  },
};

export const DoublesCanAsk: Story = {
  args: { league: { ...running, type: "DoublesMix", partnerName: "Sam Cole" } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: withdrawalWords.ask }));
    await expect(canvas.getByText(/you and Sam Cole keep your place/)).toBeVisible();
  },
};

export const FoursomesCanAsk: Story = {
  args: { league: { ...running, type: "Foursomes" } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: withdrawalWords.ask }));
    await expect(canvas.getByText(/so the Division stays 4/)).toBeVisible();
  },
};

export const Pending: Story = {
  args: { league: { ...running, withdrawal: { status: "Pending", requestedAt: "2026-12-10T09:00:00Z", decidedAt: null } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(withdrawalWords.pending)).toBeVisible();
    await expect(canvas.getByText(/You asked on 10 Dec 2026\. A manager decides\./)).toBeVisible();
    await expect(canvas.getByRole("button", { name: withdrawalWords.cancel("Winter Singles") })).toBeEnabled();
    await expect(canvas.queryByRole("button", { name: withdrawalWords.ask })).toBeNull();
  },
};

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
    await expect(canvas.getByText(withdrawalWords.leaving)).toBeVisible();
    await expect(canvas.getByText(/You leave this league when Stage 1 closes\. Until then, you and Sam Lee play on/)).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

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

export const Declined: Story = {
  args: {
    league: { ...running, withdrawal: { status: "Declined", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/A manager kept you in on 11 Dec 2026/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: withdrawalWords.ask })).toBeEnabled();
  },
};

export const Withdrawn: Story = {
  args: {
    league: { ...running, withdrawal: { status: "Accepted", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(withdrawalWords.withdrawn)).toBeVisible();
    await expect(
      canvas.getByText(/You left this league on 11 Dec 2026\. Your place stays on the ladder until Stage 1 closes/),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** The day is the Club's: accepted at 23:30 UTC on a summer's 10th, it was the 11th in London already. */
export const WithdrawnLateInTheClubsDay: Story = {
  args: {
    league: { ...running, withdrawal: { status: "Accepted", requestedAt: "2026-07-09T09:00:00Z", decidedAt: "2026-07-10T23:30:00Z" } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You left this league on 11 Jul 2026\./)).toBeVisible();
  },
};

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

export const NotStarted: Story = {
  args: { league: { ...running, stage: null, place: null } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: withdrawalWords.ask })).toBeNull();
  },
};

export const Ended: Story = {
  args: { league: { ...running, ended: true } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: withdrawalWords.ask })).toBeNull();
  },
};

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
