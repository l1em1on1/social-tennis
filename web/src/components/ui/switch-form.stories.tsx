import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn } from "storybook/test";
import { SwitchForm } from "./switch-form";

const meta = {
  title: "UI/SwitchForm",
  component: SwitchForm,
  args: {
    action: fn(async () => {}),
    fields: { leagueId: "winter", allowed: "false" },
    label: "Players can bring in a sub",
    on: true,
    children: "If a player can't make a game, someone from the club can play it for them.",
  },
} satisfies Meta<typeof SwitchForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** On, with what that means under it. A tap sends its form. */
export const On: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ args, canvas, userEvent }) => {
    const control = canvas.getByRole("switch", { name: "Players can bring in a sub" });
    await expect(control).toBeChecked();
    await expect(control).toHaveAccessibleDescription(/^If a player can't make a game/);
    await userEvent.click(control);
    await expect(args.action).toHaveBeenCalledOnce();
  },
};

export const Off: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { on: false, fields: { leagueId: "winter", allowed: "true" }, children: "Nobody can bring in a new sub." },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).not.toBeChecked();
  },
};

/** Saving: a spinner, and a second tap sends nothing. */
export const Saving: Story = {
  args: { action: fn(() => new Promise<void>(() => {})) },
  play: async ({ args, canvas, userEvent }) => {
    const control = canvas.getByRole("switch");
    await userEvent.click(control);
    await expect(control).toBeDisabled();
    control.click();
    await expect(args.action).toHaveBeenCalledOnce();
  },
};
