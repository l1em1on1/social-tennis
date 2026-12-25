import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ReactNode } from "react";
import { expect, fn } from "storybook/test";
import { allModes } from "../../../.storybook/modes";
import { PickBar } from "./pick-bar";

/** A phone's screen: the bar is pinned near its bottom, outside the story's own height. */
const screen = { width: 360, height: 640 };

const meta = {
  title: "UI/PickBar",
  component: PickBar,
  args: {
    statusId: "pick-status",
    onCancel: fn(),
    onOtherPick: fn(),
    children: "Jo Bennett picked, at place 3. Now tap where they go.",
  },
  parameters: {
    chromatic: {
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
} satisfies Meta<typeof PickBar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** While a name is picked: what a second tap does, as seen, and Cancel, described by the page's status line. */
export const Picked: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: (args) => (
    <>
      <p id={args.statusId} role="status" className="sr-only">
        {args.children}
      </p>
      <PickBar {...args} />
    </>
  ),
  play: async ({ args, canvas, userEvent }) => {
    const cancel = canvas.getByRole("button", { name: "Cancel" });
    await expect(cancel).toHaveAccessibleDescription("Jo Bennett picked, at place 3. Now tap where they go.");
    await userEvent.click(cancel);
    await expect(args.onCancel).toHaveBeenCalledOnce();
    await expect(args.onOtherPick).not.toHaveBeenCalled();
  },
};

/** Something on the page that picks, as the draw and the list do: a toggle, and its bar while it's pressed. */
function Picker({ name }: { name: string }): ReactNode {
  const [picked, setPicked] = useState(false);
  return (
    <>
      <button type="button" aria-pressed={picked} onClick={() => setPicked(!picked)} className="min-h-11 rounded-md border px-3">
        Pick {name}
      </button>
      {picked && (
        <PickBar statusId="pick-status" onCancel={() => setPicked(false)} onOtherPick={() => setPicked(false)}>
          Picked {name}.
        </PickBar>
      )}
    </>
  );
}

/** One at a time on a page: a pick in one lets go of the other's, so their bars never stack on one spot. */
export const OneAtATime: Story = {
  render: () => (
    <div className="flex gap-2">
      <p id="pick-status" role="status" className="sr-only" />
      <Picker name="in the draw" />
      <Picker name="on the list" />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Pick in the draw" }));
    await expect(canvas.getByText("Picked in the draw.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Pick on the list" }));
    await expect(canvas.getByRole("button", { name: "Pick in the draw" })).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getAllByRole("button", { name: "Cancel" })).toHaveLength(1);
    await expect(canvas.getByText("Picked on the list.")).toBeVisible();
  },
};
