import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { changePartner } from "@/lib/actions";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { PartnerMessages, partnerNotices } from "./partner-messages";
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

/** From the Team (#21 part 4): who leaves, now or at the close, and who comes in, unpaired Players first. */
export const WhoAndWhen: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("group", { name: "Who's leaving Ann Lee & Bob Ray?" })).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    const picker = canvas.getByLabelText("New partner");
    await expect(canvas.getByRole("group", { name: "In the league, no partner yet" })).toBeInTheDocument();
    // Ann stays: a woman coming in makes two women, which mixed doubles warns about and still allows.
    await userEvent.selectOptions(picker, GUS);
    await canvas.findByText(/Both are the same gender/);
    await expect(canvas.getByRole("button", { name: "Swap in the new partner" })).toBeEnabled();
  },
};

/** At the close: no new partner yet, and the button says who leaves. */
export const AtTheClose: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
    await userEvent.click(canvas.getByRole("radio", { name: /At the close/ }));
    await expect(canvas.queryByLabelText("New partner")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Save: Bob Ray leaves at the close" })).toBeEnabled();
  },
};

/** Subs off (agreed 2026-12-01): "at the close" isn't on offer, and it says why. */
export const SubsOff: Story = {
  args: { atClose: "subs-off" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radio", { name: /At the close/ })).toBeDisabled();
    await expect(canvas.getByText(/Not while subs are off/)).toBeVisible();
  },
};

/** From Bob's request to leave: he's the one leaving, so only when, and who. */
export const ForTheirRequest: Story = {
  args: { leaving: BOB },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("group", { name: /Who's leaving/ })).toBeNull();
    await expect(canvas.getByRole("group", { name: "When?" })).toBeVisible();
  },
};

/** Bob leaves at the close already: the form names who takes his place. */
export const NamingTheReplacement: Story = {
  args: { leaving: BOB, atClose: null },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("group", { name: "When?" })).toBeNull();
    await expect(canvas.getByLabelText("New partner")).toBeVisible();
  },
};

/*
 * The real `changePartner` (#288, ADR-0042), with the API's reply scripted. It lands on the page the form was on,
 * the League's or its close screen, which are snapshotted from e2e, so these render what `PartnerMessages` says there,
 * and take no snapshot.
 */
const LEAGUE_PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";
const NOW = "PUT /leagues/{leagueId}/teams/{teamId}/partner";
const noSnapshot = { chromatic: { disableSnapshot: true } };

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** Where the action landed, as the page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <PartnerMessages query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <PartnerSwapForm {...args} />
  </div>
);

/** Bob leaves now, and Hal comes in. */
async function swapInHal({ canvas, userEvent }: Play) {
  await userEvent.click(canvas.getByRole("radio", { name: "Bob Ray" }));
  await userEvent.selectOptions(canvas.getByLabelText("New partner"), HAL);
  await userEvent.click(canvas.getByRole("button", { name: "Swap in the new partner" }));
}

/** Refused: back to the League's page, unrefreshed, saying why. */
const swapRefused = (reply: { status: number; body?: unknown }, notice: string, says: RegExp): Story => ({
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [NOW]: reply }),
  play: async (context) => {
    await swapInHal(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}?notice=partner.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** From the close screen, naming who takes Bob's place: the whole app refreshes, and the close screen says so. */
export const Swapped: Story = {
  args: { leaving: BOB, atClose: null, returnTo: "close" },
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [NOW]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("New partner"), HAL);
    await userEvent.click(canvas.getByRole("button", { name: "Swap in the new partner" }));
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

/** Bob leaves at the close: the whole app refreshes, and the League's page says the Team plays on with subs. */
export const LeavesAtTheClose: Story = {
  parameters: noSnapshot,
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

/** Refused by a type the page has words for: Hal has a partner in the League already. */
export const SwapRefused = swapRefused(
  { status: 409, body: { type: "in-a-team" } },
  "in-a-team",
  /^That didn't saveThe new partner has a partner in this league already\. Pick someone else, or unpair them first\.$/,
);

/** Refused by a type it has no words for: things moved. */
export const SwapChanged = swapRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  /^That didn't saveThings moved while you were picking\. Have a look and try again\.$/,
);

/** The API refused the values: they weren't ones the form offers. */
export const SwapInvalid = swapRefused(
  { status: 400, body: { errors: { newPlayerId: ["Pick someone else."] } } },
  "invalid",
  /^That didn't saveSome of the choices weren't ones this form offers\. Reload and try again\.$/,
);

/**
 * No new partner for a swap now (the browser asks for one first, so called as a form changed by hand would): nothing is
 * sent, and the page asks for one.
 */
export const NoNewPartnerPicked: Story = {
  parameters: noSnapshot,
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
    await expect(partnerNotices.read(Object.fromEntries(new URL(landed, "http://localhost").searchParams))?.words).toEqual({
      title: "That didn't save",
      description: "Pick the new partner, then save again.",
    });
  },
};
