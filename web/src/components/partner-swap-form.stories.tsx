import { partnerWords } from "@/words/league-partners";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { queryOf } from "@/lib/__mocks__/landed";
import { changePartner } from "@/lib/actions/leagues";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { partnerNotices } from "@/words/league-partners";
import { PartnerMessages } from "./partner-messages";
import { PartnerSwapForm } from "./partner-swap-form";

const ANN = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000a2";
const GUS = "00000000-0000-4000-8000-0000000000a3";
const HAL = "00000000-0000-4000-8000-0000000000a4";

const meta = {
  title: "Forms/PartnerSwapForm",
  component: PartnerSwapForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    teamId: "00000000-0000-4000-8000-000000000002",
    teamName: "Ann Lee & Bob Ray",
    players: [
      { playerId: ANN, name: "Ann Lee", gender: "Female" },
      { playerId: BOB, name: "Bob Ray", gender: "Male" },
    ],
    candidates: [
      { playerId: HAL, name: "Hal Moss", gender: "Male", inLeague: true },
      { playerId: GUS, name: "Gus Penn", gender: "Female", inLeague: false },
    ],
    mixed: true,
    atClose: "allowed",
  },
} satisfies Meta<typeof PartnerSwapForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WhoAndWhen: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("group", { name: "Who's leaving Ann Lee & Bob Ray?" })).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    const picker = canvas.getByLabelText(partnerWords.newPartner);
    await expect(canvas.getByRole("group", { name: partnerWords.unpaired })).toBeInTheDocument();
    // Ann stays: a woman coming in makes two women, which mixed doubles warns about and still allows.
    await userEvent.selectOptions(picker, GUS);
    await canvas.findByText(/Both are the same gender/);
    await expect(canvas.getByRole("button", { name: partnerWords.submit })).toBeEnabled();
  },
};

export const AtTheClose: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    await userEvent.click(canvas.getByRole("radio", { name: /At the close/ }));
    await expect(canvas.queryByLabelText(partnerWords.newPartner)).toBeNull();
    await expect(canvas.getByRole("button", { name: "Save: Bob Ray leaves at the close" })).toBeEnabled();
  },
};

export const SubsOff: Story = {
  args: { atClose: "subs-off" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radio", { name: /At the close/ })).toBeDisabled();
    await expect(canvas.getByText(/Not while subs are off/)).toBeVisible();
  },
};

export const ForTheirRequest: Story = {
  args: { leaving: BOB },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("group", { name: /Who's leaving/ })).toBeNull();
    await expect(canvas.getByRole("group", { name: partnerWords.when })).toBeVisible();
  },
};

export const NamingTheReplacement: Story = {
  args: { leaving: BOB, atClose: null },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("group", { name: partnerWords.when })).toBeNull();
    await expect(canvas.getByLabelText(partnerWords.newPartner)).toBeVisible();
  },
};

const LEAGUE_PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";
const NOW = "PUT /leagues/{leagueId}/teams/{teamId}/partner";
type Play = Parameters<NonNullable<Story["play"]>>[0];

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <PartnerMessages query={queryOf(landed)} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <PartnerSwapForm {...args} />
  </div>
);

async function swapInHal({ canvas, userEvent }: Play): Promise<void> {
  await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
  await userEvent.selectOptions(canvas.getByLabelText(partnerWords.newPartner), HAL);
  await userEvent.click(canvas.getByRole("button", { name: partnerWords.submit }));
}

const swapRefused = (reply: { status: number; body?: unknown }, notice: string, says: RegExp): Story => ({
  render: landing,
  beforeEach: () => scriptApi({ [NOW]: reply }),
  play: async (context) => {
    await swapInHal(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}?notice=partner.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const Swapped: Story = {
  args: { leaving: BOB, atClose: null, returnTo: "close" },
  render: landing,
  beforeEach: () => scriptApi({ [NOW]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText(partnerWords.newPartner), HAL);
    await userEvent.click(canvas.getByRole("button", { name: partnerWords.submit }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! The new partner's in, and plays the team's games still to play\. The player who left has left the league\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}/close?notice=partner.swapped`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/leagues/{leagueId}/teams/{teamId}/partner", {
      params: { path: { leagueId: "00000000-0000-4000-8000-000000000001", teamId: "00000000-0000-4000-8000-000000000002" } },
      body: { leavingPlayerId: BOB, newPlayerId: HAL },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const LeavesAtTheClose: Story = {
  render: landing,
  beforeEach: () => scriptApi({ "PUT /leagues/{leagueId}/teams/{teamId}/leaving": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    await userEvent.click(canvas.getByRole("radio", { name: /At the close/ }));
    await userEvent.click(canvas.getByRole("button", { name: "Save: Bob Ray leaves at the close" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Got it! They play on, with subs when they need them\. Name the new partner before you close the Stage\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}?notice=partner.leaving`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/leagues/{leagueId}/teams/{teamId}/leaving", {
      params: { path: { leagueId: "00000000-0000-4000-8000-000000000001", teamId: "00000000-0000-4000-8000-000000000002" } },
      body: { playerId: BOB },
    });
  },
};

export const SwapRefused = swapRefused(
  { status: 409, body: { type: "in-a-team" } },
  "in-a-team",
  /^That didn't saveThe new partner has a partner in this league already\. Pick someone else, or unpair them first\.$/,
);

export const SwapChanged = swapRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  /^That didn't saveThings moved while you were picking\. Have a look and try again\.$/,
);

export const SwapInvalid = swapRefused(
  { status: 400, body: { errors: { newPlayerId: ["Pick someone else."] } } },
  "invalid",
  /^That didn't saveSome of the choices weren't ones this form offers\. Reload and try again\.$/,
);

export const NoNewPartnerPicked: Story = {
  play: async () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({
      leagueId: "00000000-0000-4000-8000-000000000001",
      teamId: "00000000-0000-4000-8000-000000000002",
      leavingPlayerId: BOB,
      when: "now",
    })) {
      form.set(name, value);
    }
    await expect(changePartner(form)).rejects.toThrow();
    const landed = `${LEAGUE_PAGE}?notice=partner.pick`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(partnerNotices.read(queryOf(landed))?.words).toEqual({
      title: "That didn't save",
      description: "Pick the new partner, then save again.",
    });
  },
};
