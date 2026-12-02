import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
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
