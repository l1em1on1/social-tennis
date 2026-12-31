import { partnerNotices, partnerWords } from "@/words/league-partners";
import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { queryOf } from "@/lib/__mocks__/landed";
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

export const OnTheTeam: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: partnerWords.trigger("Ann Lee & Bob Ray") }));
    const sheet = within(await canvas.findByRole("dialog", { name: partnerWords.change("Ann Lee & Bob Ray") }));
    await expect(sheet.getByRole("group", { name: partnerWords.who("Ann Lee & Bob Ray") })).toBeVisible();
  },
};

export const LeavingAtTheClose: Story = {
  args: {
    team: { ...meta.args.team, leavingPlayerId: BOB },
    trigger: leagueManagerWords.namePartner,
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.namePartner }));
    const sheet = within(await canvas.findByRole("dialog", { name: partnerWords.replace("Bob Ray") }));
    await expect(sheet.getByText(partnerWords.atClose({ name: "Bob Ray", team: "Ann Lee & Bob Ray" }))).toBeVisible();
    await expect(sheet.getByLabelText(partnerWords.newPartner)).toBeVisible();
    await expect(sheet.getByRole("button", { name: partnerWords.undo("Bob Ray") })).toBeEnabled();
  },
};

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <PartnerMessages query={queryOf(landed)} />
    </div>
  ) : null;
}

export const TakenBack: Story = {
  args: LeavingAtTheClose.args,
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <PartnerSheet {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ "DELETE /leagues/{leagueId}/teams/{teamId}/leaving": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.namePartner }));
    const sheet = within(await canvas.findByRole("dialog", { name: partnerWords.replace("Bob Ray") }));
    await userEvent.click(sheet.getByRole("button", { name: partnerWords.undo("Bob Ray") }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(partnerNotices.words.done.stays);
    await expect(redirect).toHaveBeenCalledWith("/manage/leagues/00000000-0000-4000-8000-000000000001?notice=partner.stays");
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const TakenBackTooLate: Story = {
  args: LeavingAtTheClose.args,
  render: TakenBack.render,
  beforeEach: () => scriptApi({ "DELETE /leagues/{leagueId}/teams/{teamId}/leaving": { status: 409, body: { type: "already-decided" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.namePartner }));
    const sheet = within(await canvas.findByRole("dialog", { name: partnerWords.replace("Bob Ray") }));
    await userEvent.click(sheet.getByRole("button", { name: partnerWords.undo("Bob Ray") }));
    await expect(await canvas.findByText(partnerNotices.words.refused["already-decided"].title)).toBeVisible();
    await expect(redirect).toHaveBeenCalledWith("/manage/leagues/00000000-0000-4000-8000-000000000001?notice=partner.already-decided");
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};
