import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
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

/** On the Team's row (#21 part 4): an icon button, named for the Team, opens the sheet. */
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
