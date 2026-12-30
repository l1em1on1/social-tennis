import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { otherReplyWords as words } from "@/words/replies";
import { ALEX, JO, SAM } from "./coaching-story-data";
import { OtherReplies } from "./other-replies";

const meta = {
  title: "Manage/OtherReplies",
  component: OtherReplies,
  args: { outs: [ALEX], noReply: [JO, SAM] },
} satisfies Meta<typeof OtherReplies>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OutAndNoReply: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(ALEX.name)).not.toBeVisible();
    await userEvent.click(canvas.getByText(words.out(1)));
    await expect(canvas.getByText(ALEX.name)).toBeVisible();
    await userEvent.click(canvas.getByText(words.noReply(2)));
    await expect(canvas.getByRole("list", { name: words.noReply(2) })).toHaveTextContent(`${JO.name}${SAM.name}`);
  },
};

export const EveryoneSaid: Story = {
  args: { noReply: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.out(1))).toBeVisible();
    await expect(canvas.queryByText(words.noReply(0))).toBeNull();
  },
};
