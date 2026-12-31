import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { PageNotice } from "./page-notice";
import { refusalText } from "@/lib/__mocks__/landed";
import { conflictWords } from "@/words/writes";

const meta = { title: "Shell/PageNotice", component: PageNotice } satisfies Meta<typeof PageNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Conflict: Story = {
  parameters: { nextjs: { navigation: { query: { notice: "page.conflict" } } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(refusalText(conflictWords));
  },
};

export const NotForTheLayout: Story = {
  parameters: {
    nextjs: { navigation: { query: { notice: "teams.conflict" } } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};
