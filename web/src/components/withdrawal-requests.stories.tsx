import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { LeagueRefusal } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { queryOf } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { WithdrawalRequests } from "./withdrawal-requests";

const meta = {
  title: "League/WithdrawalRequests",
  component: WithdrawalRequests,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    stageNumber: 1,
    foursomes: false,
    timeZone: "Europe/London",
    requests: [
      {
        id: "00000000-0000-4000-8000-000000000011",
        teamId: "00000000-0000-4000-8000-000000000021",
        playerId: "00000000-0000-4000-8000-000000000031",
        playerName: "Vic Patel",
        teamName: "Vic Patel",
        requestedAt: "2026-12-10T09:00:00Z",
      },
      {
        id: "00000000-0000-4000-8000-000000000012",
        teamId: "00000000-0000-4000-8000-000000000022",
        playerId: "00000000-0000-4000-8000-000000000032",
        playerName: "Ann Lee",
        teamName: "Ann Lee & Bob Ray",
        requestedAt: "2026-12-12T09:00:00Z",
      },
    ],
  },
} satisfies Meta<typeof WithdrawalRequests>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Waiting: Story = {
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: leagueManagerWords.leaveRequests })).getAllByRole("listitem");
    await expect(rows[0]).toHaveTextContent("Vic PatelAsked 10 Dec 2026");
    await expect(rows[1]).toHaveTextContent("Ann LeeFor Ann Lee & Bob Ray. Asked 12 Dec 2026");
    await expect(
      canvas.getByRole("button", { name: `${leagueManagerWords.agree} ${leagueManagerWords.leavingNamed("Ann Lee & Bob Ray")}` }),
    ).toBeEnabled();
    await expect(canvas.getByRole("button", { name: leagueManagerWords.declineLeaving("Ann Lee") })).toBeEnabled();
    await expect(canvas.getByText("2 waiting")).toBeVisible();
  },
};

/** The day is the Club's: asked at 23:30 UTC on a summer's 10th, it was the 11th in London already. */
export const AskedLateInTheClubsDay: Story = {
  args: { requests: [{ ...meta.args.requests[0], requestedAt: "2026-07-10T23:30:00Z" }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent("Vic PatelAsked 11 Jul 2026");
  },
};

export const ApproveSheet: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: `${leagueManagerWords.agree} ${leagueManagerWords.leavingNamed("Vic Patel")}` }),
    );
    const sheet = within(canvas.getByRole("dialog", { name: leagueManagerWords.confirmLeaving("Vic Patel") }));
    await expect(sheet.getByText(/Vic Patel keeps its place until Stage 1 closes/)).toBeVisible();
    await expect(sheet.getByText(/it leaves the ladder, or you name a player waiting for a place to take it/)).toBeVisible();
    await expect(sheet.getByRole("button", { name: leagueManagerWords.approveLeaving("Vic Patel") })).toBeEnabled();
  },
};

export const Foursomes: Story = {
  args: { foursomes: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: `${leagueManagerWords.agree} ${leagueManagerWords.leavingNamed("Vic Patel")}` }),
    );
    const sheet = within(canvas.getByRole("dialog", { name: leagueManagerWords.confirmLeaving("Vic Patel") }));
    await expect(sheet.getByText(/so the Division stays 4/)).toBeVisible();
  },
};

export const NoneWaiting: Story = {
  args: { requests: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText(leagueManagerWords.asking)).toBeNull();
  },
};

const DECIDE = "PUT /leagues/{leagueId}/withdrawals/{requestId}";
const PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <LeagueRefusal query={queryOf(landed)} /> : null;
}

const declineRefused = (type: string, notice: string, says: RegExp): Story => ({
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <WithdrawalRequests {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ [DECIDE]: { status: 409, body: { type } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.declineLeaving("Vic Patel") }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=withdrawals.${notice}`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/leagues/{leagueId}/withdrawals/{requestId}", {
      params: { path: { leagueId: "00000000-0000-4000-8000-000000000001", requestId: "00000000-0000-4000-8000-000000000011" } },
      body: { accept: false },
    });
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const DecidedAlready = declineRefused(
  "already-decided",
  "already-decided",
  /^Someone got there firstAnother manager approved or declined it first\. The lists below are up to date\.$/,
);

export const DecideOffTheLadder = declineRefused(
  "not-on-the-ladder",
  "not-on-the-ladder",
  /^That team can't withdraw nowIt isn't on the ladder of an open Stage any more/,
);

export const DecideConflict = declineRefused("stage-closed", "conflict", /^That didn't go throughSomeone else may have decided it first/);
