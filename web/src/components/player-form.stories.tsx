import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { PlayerForm } from "./player-form";

const meta = {
  title: "Forms/PlayerForm",
  component: PlayerForm,
  args: { id: "player", label: "Your name", submitLabel: "Save name", from: "/" },
} satisfies Meta<typeof PlayerForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The first sign-in asks only for a name. */
export const FirstSignIn: Story = { args: { hint: "As it appears on the ladder." } };

/** Profiles adds a Player with a gender. Its Level is the club's to give (#15), so it isn't asked. */
export const AddWithDetails: Story = {
  args: { id: "new-player", label: "Player's name", submitLabel: "Add player", from: "/profiles", details: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Plays as")).toBeVisible();
    await expect(canvas.queryByText("Level")).toBeNull();
  },
};

/** Editing: the name and gender change here, and the Level a Club manager gave is shown, not changed (#15). */
export const Edit: Story = {
  args: {
    id: "edit-player",
    label: "Name",
    submitLabel: "Save",
    from: "/profiles",
    details: true,
    player: { id: "p1", name: "Alex Junior", gender: "Male", level: 2 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Level")).toBeVisible();
    await expect(canvas.getByText("2")).toBeVisible();
    await expect(canvas.getByText(/Your club sets it/)).toBeVisible();
    await expect(canvas.queryByRole("combobox", { name: "Level" })).toBeNull();
  },
};

/** A Player the club hasn't given a Level yet. */
export const EditWithNoLevel: Story = {
  args: {
    ...Edit.args,
    player: { id: "p2", name: "Sam Lee", gender: null, level: null },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not set yet")).toBeVisible();
  },
};
