import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { PartnerMessages } from "./partner-messages";
import { PartnerSheet } from "./partner-sheet";

const ANN = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000a2";

const meta = {
  title: "League/PartnerSheet",
  component: PartnerSheet,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    team: {
      teamId: "00000000-0000-4000-8000-000000000002",
      players: [
        { playerId: ANN, name: "Ann Lee", gender: "Female" },
        { playerId: BOB, name: "Bob Ray", gender: "Male" },
      ],
      leavingPlayerId: null,
    },
    candidates: [{ playerId: "00000000-0000-4000-8000-0000000000a3", name: "Gus Penn", gender: "Male", inLeague: false }],
    mixed: true,
    atClose: "allowed",
    trigger: "icon",
  },
} satisfies Meta<typeof PartnerSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

/** On the Team's row: an icon button, named for the Team, opens the sheet. */
export const OnTheTeam: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Partner: change Ann Lee & Bob Ray's partner" }));
    const sheet = within(await canvas.findByRole("dialog", { name: "Change Ann Lee & Bob Ray's partner?" }));
    await expect(sheet.getByRole("group", { name: "Who's leaving Ann Lee & Bob Ray?" })).toBeVisible();
  },
};

/** Bob leaves at the close: name who takes his place, or take it back. */
export const LeavingAtTheClose: Story = {
  args: {
    team: { ...meta.args.team, leavingPlayerId: BOB },
    trigger: "Name the new partner",
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Name the new partner" }));
    const sheet = within(await canvas.findByRole("dialog", { name: "Who takes Bob Ray's place?" }));
    await expect(sheet.getByText(/Bob Ray leaves Ann Lee & Bob Ray at the close/)).toBeVisible();
    await expect(sheet.getByLabelText("New partner")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Take it back: Bob Ray stays" })).toBeEnabled();
  },
};

/** Where the real `takeBackPartnerLeaving` landed (ADR-0042), as the page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <PartnerMessages query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} />
    </div>
  ) : null;
}

/**
 * Bob stays after all: the whole app refreshes, and the League's page says nothing waits on the close for them. That
 * page is snapshotted from e2e, so this takes no snapshot.
 */
export const TakenBack: Story = {
  args: LeavingAtTheClose.args,
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <PartnerSheet {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ "DELETE /leagues/{leagueId}/teams/{teamId}/leaving": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Name the new partner" }));
    const sheet = within(await canvas.findByRole("dialog", { name: "Who takes Bob Ray's place?" }));
    await userEvent.click(sheet.getByRole("button", { name: "Take it back: Bob Ray stays" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! They stay, and nothing waits on the close for them\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith("/manage/leagues/00000000-0000-4000-8000-000000000001?notice=partner.stays");
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Another manager settled it first: the Team withdrew, or the new partner's in. The page comes back as it is now. */
export const TakenBackTooLate: Story = {
  args: LeavingAtTheClose.args,
  parameters: { chromatic: { disableSnapshot: true } },
  render: TakenBack.render,
  beforeEach: () => scriptApi({ "DELETE /leagues/{leagueId}/teams/{teamId}/leaving": { status: 409, body: { type: "already-decided" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Name the new partner" }));
    const sheet = within(await canvas.findByRole("dialog", { name: "Who takes Bob Ray's place?" }));
    await userEvent.click(sheet.getByRole("button", { name: "Take it back: Bob Ray stays" }));
    await expect(await canvas.findByText("They've left already")).toBeVisible();
    await expect(redirect).toHaveBeenCalledWith("/manage/leagues/00000000-0000-4000-8000-000000000001?notice=partner.already-decided");
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};
