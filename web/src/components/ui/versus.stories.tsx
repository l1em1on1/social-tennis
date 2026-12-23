import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { Versus } from "./versus";

const meta = {
  title: "UI/Versus",
  component: Versus,
  args: { sides: ["Ann Lee & Bob Ray", "Cat Moss & Dan Hill"] },
} satisfies Meta<typeof Versus>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The second side has a line of its own, however much room there is. */
export const Sides: Story = {
  play: async ({ canvas }) => {
    const first = canvas.getByText("Ann Lee & Bob Ray").getBoundingClientRect();
    await expect(canvas.getByText("v Cat Moss & Dan Hill").getBoundingClientRect().top).toBeGreaterThanOrEqual(first.bottom);
  },
};

/** Singles on your own list: only who you play. */
export const NobodyFirst: Story = { args: { sides: [null, "Dev Shah"] } };
