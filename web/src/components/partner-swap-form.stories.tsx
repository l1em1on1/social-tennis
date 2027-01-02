import { partnerWords } from "@/words/league-partners";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, fn, mocked, waitFor } from "storybook/test";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { changePartner } from "@/lib/actions/league-withdrawals";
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
    await expect(canvas.getByRole("group", { name: partnerWords.who("Ann Lee & Bob Ray") })).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    const picker = canvas.getByLabelText(partnerWords.newPartner);
    await expect(canvas.getByRole("group", { name: partnerWords.unpaired })).toBeInTheDocument();
    // Ann stays: a woman coming in makes two women, which mixed doubles warns about and still allows.
    await userEvent.selectOptions(picker, GUS);
    await canvas.findByText(partnerWords.mixed);
    await expect(canvas.getByRole("button", { name: partnerWords.submit })).toBeEnabled();
  },
};

export const AtTheClose: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    await userEvent.click(canvas.getByRole("radio", { name: new RegExp(partnerWords.close) }));
    await expect(canvas.queryByLabelText(partnerWords.newPartner)).toBeNull();
    await expect(canvas.getByRole("button", { name: partnerWords.saveLater("Bob Ray") })).toBeEnabled();
  },
};

export const SubsOff: Story = {
  args: { atClose: "subs-off" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radio", { name: new RegExp(partnerWords.close) })).toBeDisabled();
    await expect(canvas.getByText(partnerWords.noSubs)).toBeVisible();
  },
};

export const ForTheirRequest: Story = {
  args: { leaving: BOB },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("group", { name: partnerWords.who("Ann Lee & Bob Ray") })).toBeNull();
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

const swapRefused = (reply: { status: number; body?: unknown }, notice: string, says: string): Story => ({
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
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(partnerNotices.words.done.swapped);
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
    await userEvent.click(canvas.getByRole("radio", { name: new RegExp(partnerWords.close) }));
    await userEvent.click(canvas.getByRole("button", { name: partnerWords.saveLater("Bob Ray") }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(partnerNotices.words.done.leaving);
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
  refusalText(partnerNotices.words.refused["in-a-team"]),
);

export const SwapChanged = swapRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  refusalText(partnerNotices.words.refused.changed),
);

export const SwapInvalid = swapRefused(
  { status: 400, body: { errors: { newPlayerId: ["Pick someone else."] } } },
  "invalid",
  refusalText(partnerNotices.words.refused.invalid),
);

/** A bad id ends the action without a redirect, which would mount the story again. */
export const ChoicesKeptUnsaved: Story = {
  args: { leagueId: "none" },
  play: async (context) => {
    const { canvas } = context;
    const reset = fn();
    canvas.getByRole("button", { name: partnerWords.submit }).closest("form")!.addEventListener("reset", reset);
    await swapInHal(context);
    await waitFor(() => expect(reset).toHaveBeenCalled());
    await expect(canvas.getByRole("radio", { name: "Bob Ray" })).toBeChecked();
  },
};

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
    await expect(partnerNotices.read(queryOf(landed))?.words).toEqual(partnerNotices.words.refused.pick);
  },
};
