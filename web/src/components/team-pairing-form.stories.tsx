import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { LeagueRefusal } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { TeamPairingForm } from "./team-pairing-form";

const meta = {
  title: "Forms/TeamPairingForm",
  component: TeamPairingForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    mixed: false,
    players: [
      { playerId: "00000000-0000-4000-8000-0000000000a1", name: "Alex Morgan", gender: "Female" },
      { playerId: "00000000-0000-4000-8000-0000000000a2", name: "Jo Bennett", gender: "Male" },
      { playerId: "00000000-0000-4000-8000-0000000000a3", name: "Priya Shah", gender: "Female" },
      { playerId: "00000000-0000-4000-8000-0000000000a4", name: "Sam Morgan", gender: null },
    ],
  },
} satisfies Meta<typeof TeamPairingForm>;
export default meta;
type Story = StoryObj<typeof meta>;

type Play = Parameters<NonNullable<Story["play"]>>[0];

export const Doubles: Story = {};

/** Mixed doubles: each Player's gender is shown, and two of the same gender get a warning, not a refusal. */
export const MixedSameGender: Story = {
  args: { mixed: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("First player"), "00000000-0000-4000-8000-0000000000a1");
    await userEvent.selectOptions(canvas.getByLabelText("Second player"), "00000000-0000-4000-8000-0000000000a3");
    await canvas.findByText(/Both are the same gender/);
  },
};

/*
 * The real `pairTeam` (#288, ADR-0042), with the API's reply scripted. A refusal lands on the League's Manager page,
 * which is snapshotted from e2e, so these render what it says above its cards, and take no snapshot.
 */
const PAIR = "POST /leagues/{leagueId}/teams";
const PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";
const noSnapshot = { chromatic: { disableSnapshot: true } };

/** Where the action landed, as the League's Manager page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <LeagueRefusal query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <TeamPairingForm {...args} />
  </div>
);

/** Alex and Jo, paired. */
async function pair({ canvas, userEvent }: Play) {
  await userEvent.selectOptions(canvas.getByLabelText("First player"), "00000000-0000-4000-8000-0000000000a1");
  await userEvent.selectOptions(canvas.getByLabelText("Second player"), "00000000-0000-4000-8000-0000000000a2");
  await userEvent.click(canvas.getByRole("button", { name: "Pair as a team" }));
}

/** One of them was paired meanwhile, or left the League: any 409 is the conflict, and nothing refreshes. */
export const PairConflict: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [PAIR]: { status: 409, body: { type: "not-unpaired" } } }),
  play: async (context) => {
    await pair(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      /^That didn't go throughSomeone else may have decided it first, or the player is no longer a member of the club\./,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=teams.conflict`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** The API wouldn't pair them: the page says who it pairs. */
export const PairRefused: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [PAIR]: { status: 400, body: { errors: { secondPlayerId: ["Pick two different players."] } } } }),
  play: async (context) => {
    await pair(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      /^That pairing didn't workPick two different players who don't have a partner yet\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=teams.invalid`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};
