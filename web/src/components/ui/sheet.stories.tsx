import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { allModes } from "../../../.storybook/modes";
import { Button } from "./button";
import { Sheet } from "./sheet";

/**
 * The open sheet is fixed to a phone's bottom, outside the story's own height.
 */
const screen = { width: 360, height: 640 };

const meta = {
  title: "UI/Sheet",
  component: Sheet,
  args: {
    title: "Remove Anna Smith?",
    trigger: "Remove",
    children: (
      <>
        <p className="text-fg-muted">Anna Smith won&apos;t be a member of Riverside Tennis Club any more.</p>
        <Button variant="danger" fullWidth>
          Remove from club
        </Button>
      </>
    ),
  },
} satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = {
  // A whole screen, so Chromatic's snapshot reaches the sheet at the bottom.
  parameters: {
    chromatic: {
      disableSnapshot: false,
      modes: {
        light: { ...allModes.light, viewport: screen },
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="min-h-[608px]">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove" }));
  },
};

export const IconTrigger: Story = {
  args: { triggerIcon: "trash", trigger: "Remove Anna Smith", triggerTone: "danger" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Remove Anna Smith" })).toHaveAttribute("aria-haspopup", "dialog");
  },
};
