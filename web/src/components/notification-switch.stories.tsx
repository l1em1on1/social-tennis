import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { Card } from "./ui/card";
import { NotificationSwitch } from "./notification-switch";

const meta = {
  title: "Profiles/NotificationSwitch",
  component: NotificationSwitch,
  args: { on: true },
  // As Profiles shows it, on its card.
  decorators: [
    (Story) => (
      <Card title="Notifications">
        <Story />
      </Card>
    ),
  ],
} satisfies Meta<typeof NotificationSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const On: Story = {};

export const Off: Story = { args: { on: false } };

/**
 * Two taps in a row: off, then on again, each at once, while the saves are still going (Storybook's never finish, so
 * the spinner stays).
 */
export const TappedTwice: Story = {
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole("switch", { name: "Email me about my games and socials" });
    await expect(toggle).toBeChecked();

    await userEvent.click(toggle);
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toHaveAccessibleDescription("We won't email you about your games or socials. Sign-in links still come.");

    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
    await expect(toggle).toHaveAttribute("aria-busy", "true");
    // Nothing is said until the last tap's save answers.
    await expect(canvas.getByRole("status")).toBeEmptyDOMElement();
  },
};
