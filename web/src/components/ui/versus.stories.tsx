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

/** Each side has a line of its own, however much room there is, and both names start on one edge. */
export const Sides: Story = {
  play: async ({ canvas }) => {
    const [first, second] = ["Ann Lee & Bob Ray", "Cat Moss & Dan Hill"].map((side) => canvas.getByText(side).getBoundingClientRect());
    await expect(second.top).toBeGreaterThanOrEqual(first.bottom);
    await expect(second.left).toBe(first.left);
  },
};

/** Singles on your own list: only who you play. */
export const NobodyFirst: Story = { args: { sides: [null, "Dev Shah"] } };
