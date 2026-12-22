import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { NotificationBell } from "./notification-bell";

const meta = {
  title: "Shell/NotificationBell",
  component: NotificationBell,
  decorators: [
    (Story) => (
      // On the header's court, where the app shows it: its colours are the court's.
      <div className="flex justify-end bg-court p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NotificationBell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NothingUnread: Story = {
  args: { unread: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Notifications" })).toHaveTextContent(/^$/);
  },
};

export const Unread: Story = {
  args: { unread: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Notifications, 3 unread" })).toHaveTextContent(/^3$/);
  },
};

/** More than the badge has room for. */
export const Many: Story = {
  args: { unread: 12 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Notifications, 9+ unread" })).toHaveTextContent(/^9\+$/);
  },
};
