import { manageWords } from "@/words/manage";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { CopyField } from "./copy-field";

const meta = {
  title: "Manage/CopyField",
  component: CopyField,
  args: {
    id: "join-link-url",
    label: manageWords.linkLabel("Riverside Tennis Club"),
    hint: manageWords.share,
    value: "https://hitsandgiggles.example/join/FixedJoinCodeForSnapsh",
  },
} satisfies Meta<typeof CopyField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const JoinLink: Story = {
  play: async ({ canvas }) => {
    const field = canvas.getByLabelText(manageWords.linkLabel("Riverside Tennis Club"));
    await expect(field).toHaveValue("https://hitsandgiggles.example/join/FixedJoinCodeForSnapsh");
    await expect(field).toHaveAttribute("readonly");
  },
};
