import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { NotificationList } from "./notification-list";
import { Card } from "./ui/card";

const READ = "PUT /notifications/read";

const invited = {
  id: "00000000-0000-4000-8000-000000d00001",
  title: "You're invited to Thursday Club Night",
  lines: [
    "Alex Morgan is invited to Thursday Club Night at Riverside Tennis Club.",
    "Thursdays, 19:00–21:00",
    "Say you're in for the weeks you can play.",
  ],
  link: { text: "See the social", path: "/socials/00000000-0000-4000-8000-000000d00002" },
  sentAt: "2026-11-20T09:15:00.123456+00:00",
  read: false,
};
const dated = {
  id: "00000000-0000-4000-8000-000000d00003",
  title: "Your game's on: Tue 24 Nov, 18:30",
  lines: ["Chris Lee set the date for your game.", "Alex Morgan v Chris Lee", "Tue 24 Nov, 18:30 · 6 - astro"],
  link: { text: "See the game", path: "/games/00000000-0000-4000-8000-000000d00004" },
  sentAt: "2026-11-18T20:40:00+00:00",
  read: true,
};

const meta = {
  title: "Notifications/NotificationList",
  component: NotificationList,
  args: { notifications: [invited, dated] },
  beforeEach: () => scriptApi({ [READ]: { status: 204 } }),
  // As its page shows it, on a card.
  decorators: [
    (Story) => (
      <Card>
        <Story />
      </Card>
    ),
  ],
} satisfies Meta<typeof NotificationList>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Showing them marks them read, up to the newest unread one as the API wrote its time, and the bell refreshes. */
export const OneNew: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/notifications/read", { params: {}, body: { through: invited.sentAt } });
    await expect(canvas.getAllByText("New")).toHaveLength(1);
  },
};

/** What each refresh of the page hands the list: one arrives while it's open, then comes back read. */
const REFRESHES = [[dated], [invited, dated], [{ ...invited, read: true }, dated]];

/** A press stands in for the page's refresh. */
function Refreshed() {
  const [refreshes, setRefreshes] = useState(0);
  return (
    <>
      <NotificationList notifications={REFRESHES[refreshes]} />
      <button type="button" className="sr-only" onClick={() => setRefreshes(refreshes + 1)}>
        Refresh
      </button>
    </>
  );
}

/** One that arrives while the list is open is new, and still says so once a refresh brings it back read. */
export const StillNewOnceRead: Story = {
  render: () => <Refreshed />,
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByText("New")).not.toBeInTheDocument();
    const refresh = canvas.getByRole("button", { name: "Refresh" });
    await userEvent.click(refresh);
    await expect(canvas.getAllByText("New")).toHaveLength(1);
    await userEvent.click(refresh);
    await expect(canvas.getAllByText("New")).toHaveLength(1);
  },
};

/** Nothing unread: nothing is sent, and nothing says it's new. */
export const AllRead: Story = {
  args: { notifications: [{ ...invited, read: true }, dated] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("New")).not.toBeInTheDocument();
    await expect(apiCall).not.toHaveBeenCalled();
  },
};
