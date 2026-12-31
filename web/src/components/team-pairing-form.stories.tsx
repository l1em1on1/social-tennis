import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { LeagueRefusal } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { queryOf } from "@/lib/__mocks__/landed";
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

export const MixedSameGender: Story = {
  args: { mixed: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText(leagueManagerWords.first), "00000000-0000-4000-8000-0000000000a1");
    await userEvent.selectOptions(canvas.getByLabelText(leagueManagerWords.second), "00000000-0000-4000-8000-0000000000a3");
    await canvas.findByText(leagueManagerWords.pairingHint);
  },
};

const PAIR = "POST /leagues/{leagueId}/teams";
const PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <LeagueRefusal query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <TeamPairingForm {...args} />
  </div>
);

async function pair({ canvas, userEvent }: Play): Promise<void> {
  await userEvent.selectOptions(canvas.getByLabelText(leagueManagerWords.first), "00000000-0000-4000-8000-0000000000a1");
  await userEvent.selectOptions(canvas.getByLabelText(leagueManagerWords.second), "00000000-0000-4000-8000-0000000000a2");
  await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.pairTeam }));
}

export const PairConflict: Story = {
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

export const PairRefused: Story = {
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
