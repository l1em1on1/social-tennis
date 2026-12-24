import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { LeagueRefusal } from "@/app/(app)/manage/leagues/[leagueId]/notices";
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

/** Who asked and when; in doubles, for which Team. Each Approve is named for its Team. */
export const Waiting: Story = {
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: "Requests to leave" })).getAllByRole("listitem");
    await expect(rows[0]).toHaveTextContent("Vic PatelAsked 10 Dec 2026");
    await expect(rows[1]).toHaveTextContent("Ann LeeFor Ann Lee & Bob Ray. Asked 12 Dec 2026");
    await expect(canvas.getByRole("button", { name: "Approve Ann Lee & Bob Ray leaving" })).toBeEnabled();
    await expect(canvas.getByRole("button", { name: "Decline Ann Lee's request to leave" })).toBeEnabled();
    await expect(canvas.getByText("2 waiting")).toBeVisible();
  },
};

/** The day is the Club's: asked at 23:30 UTC on a summer's 10th, it was the 11th in London already. */
export const AskedLateInTheClubsDay: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: { requests: [{ ...meta.args.requests[0], requestedAt: "2026-07-10T23:30:00Z" }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent("Vic PatelAsked 11 Jul 2026");
  },
};

/** Approve opens a sheet that says what follows before anything changes. */
export const ApproveSheet: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Approve Vic Patel leaving" }));
    const sheet = within(canvas.getByRole("dialog", { name: "Vic Patel leaving?" }));
    await expect(sheet.getByText(/Vic Patel keeps its place until Stage 1 closes/)).toBeVisible();
    await expect(sheet.getByText(/it leaves the ladder, or you name a player waiting for a place to take it/)).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Approve: Vic Patel leaves the league" })).toBeEnabled();
  },
};

/** In Foursomes, a replacement is named at the close: the sheet says so. */
export const Foursomes: Story = {
  args: { foursomes: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Approve Vic Patel leaving" }));
    const sheet = within(canvas.getByRole("dialog", { name: "Vic Patel leaving?" }));
    await expect(sheet.getByText(/so the Division stays 4/)).toBeVisible();
  },
};

/** Nobody asking: no card at all. */
export const NoneWaiting: Story = {
  args: { requests: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Asking to leave")).toBeNull();
  },
};

/*
 * The real `decideWithdrawal` (ADR-0042), declining Vic's request with the API's reply scripted. A refusal lands on
 * the League's Manager page, which is snapshotted from e2e, so these render what it says above its cards, and take no
 * snapshot.
 */
const DECIDE = "PUT /leagues/{leagueId}/withdrawals/{requestId}";
const PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";

/** Where the action landed, as the League's Manager page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <LeagueRefusal query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} /> : null;
}

/** Declined, and refused: back to the League's page, unrefreshed, saying why. */
const declineRefused = (type: string, notice: string, says: RegExp): Story => ({
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <WithdrawalRequests {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ [DECIDE]: { status: 409, body: { type } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Decline Vic Patel's request to leave" }));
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

/** The Stage closed, or the League ended, since the page loaded. */
export const DecideOffTheLadder = declineRefused(
  "not-on-the-ladder",
  "not-on-the-ladder",
  /^That team can't withdraw nowIt isn't on the ladder of an open Stage any more/,
);

/** A conflict the page has no words of its own for (its last Stage closed): the generic one. */
export const DecideConflict = declineRefused("stage-closed", "conflict", /^That didn't go throughSomeone else may have decided it first/);
