import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { Phrases } from "./phrases";

const meta = {
  title: "UI/Phrases",
  component: Phrases,
  args: { children: "Summer Doubles · play by 4 Dec 2026 · Court 2" },
  render: (args) => (
    <p className="w-52">
      <Phrases {...args} />
    </p>
  ),
} satisfies Meta<typeof Phrases>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Narrow: Story = {
  play: async ({ canvas }) => {
    const [first, second] = [canvas.getByText("Summer Doubles ·"), canvas.getByText("play by 4 Dec 2026 ·")];
    await expect(second.getBoundingClientRect().top).toBeGreaterThanOrEqual(first.getBoundingClientRect().bottom);
    await expect(second.getBoundingClientRect().height).toBe(first.getBoundingClientRect().height);
  },
};
