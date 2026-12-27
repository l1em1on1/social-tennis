import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { NotificationBell } from "./notification-bell";
import { notificationWords } from "@/words/notifications";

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
    await expect(canvas.getByRole("link", { name: notificationWords.title })).toHaveTextContent(/^$/);
  },
};

export const Unread: Story = {
  args: { unread: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: notificationWords.unread("3") })).toHaveTextContent(/^3$/);
  },
};

export const Many: Story = {
  args: { unread: 12 },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: notificationWords.unread("9+") })).toHaveTextContent(/^9\+$/);
  },
};
