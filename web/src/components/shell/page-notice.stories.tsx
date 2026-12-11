import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { PageNotice } from "./page-notice";

const meta = { title: "Shell/PageNotice", component: PageNotice } satisfies Meta<typeof PageNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A write conflicted with how things are now, and nothing has words for why. */
export const Conflict: Story = {
  parameters: { nextjs: { navigation: { query: { notice: "page.conflict" } } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      /^That didn't go throughThings moved while you were looking\. Have a look and try again\.$/,
    );
  },
};

/** A notice of the page's own, or none, is the page's to show: the layout says nothing. */
export const NotForTheLayout: Story = {
  parameters: {
    nextjs: { navigation: { query: { notice: "teams.conflict" } } },
    chromatic: { disableSnapshot: true },
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};
