import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { SubmitButton } from "./submit-button";

const never = (): Promise<void> => new Promise<void>(() => {});

const meta = {
  title: "UI/SubmitButton",
  component: SubmitButton,
  args: { children: "Save name", pendingLabel: "Saving…" },
  decorators: [
    (Story) => (
      <form action={never}>
        <Story />
      </form>
    ),
  ],
} satisfies Meta<typeof SubmitButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Danger: Story = { args: { variant: "danger", children: "Remove from club", pendingLabel: "Removing…" } };

export const OneOfSeveral: Story = {
  render: () => (
    <div className="flex gap-2">
      <SubmitButton name="answer" value="In">
        In
      </SubmitButton>
      <SubmitButton name="answer" value="Maybe" variant="secondary">
        Maybe
      </SubmitButton>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Maybe" }));
    await expect(canvas.getByRole("button", { name: "Maybe" })).toHaveAttribute("aria-busy", "true");
    await expect(canvas.getByRole("button", { name: "In" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "In" })).not.toHaveAttribute("aria-busy");
  },
};

export const Pending: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { fullWidth: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    await canvas.findByRole("button", { name: "Saving…" });
  },
};
