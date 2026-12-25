import type { ReactElement } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { Card } from "./ui/card";
import { NotificationGroupSwitches, NotificationSwitch, SocialNotificationSwitch } from "./notification-switch";

const GROUP = "PUT /notifications/preference/groups/{group}";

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

/** With its groups under it, as Profiles shows them while it's on. */
const withGroups = (on: { Games: boolean; Socials: boolean; Managing?: boolean }): ReactElement => (
  <div className="flex flex-col gap-4">
    <NotificationSwitch on />
    <NotificationGroupSwitches on={{ Leagues: true, Managing: null, ...on }} />
  </div>
);

export const On: Story = { render: () => withGroups({ Games: true, Socials: true }) };

export const Off: Story = { args: { on: false } };

/** Someone who runs a Club, a League or a Social has a switch of their own. */
export const ForManagers: Story = { render: () => withGroups({ Games: true, Socials: true, Managing: true }) };

export const OneGroupOff: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => withGroups({ Games: true, Socials: false }),
};

/**
 * Two taps in a row: off, then on again, each at once, while the saves are still going (Storybook's never finish, so
 * the spinner stays).
 */
export const TappedTwice: Story = {
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole("switch", { name: "All notifications" });
    await expect(toggle).toBeChecked();

    await userEvent.click(toggle);
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toHaveAccessibleDescription("You won't get any updates. Sign-in links still come.");

    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
    await expect(toggle).toHaveAttribute("aria-busy", "true");
    // Nothing is said until the last tap's save answers.
    await expect(canvas.getByRole("status")).toBeEmptyDOMElement();
  },
};

/** One group turned off: only its own is sent, and it says so under that switch. */
export const GroupTurnedOff: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => withGroups({ Games: true, Socials: true }),
  beforeEach: () => scriptApi({ [GROUP]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "Socials" }));
    await expect(await canvas.findByText("Got it! Your preference is saved.")).toBeVisible();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/notifications/preference/groups/{group}", {
      params: { path: { group: "Socials" } },
      body: { on: false },
    });
    await expect(canvas.getByRole("switch", { name: "Games" })).toBeChecked();
  },
};

/** A save that fails puts the switch back, and says so. */
export const GroupFails: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => withGroups({ Games: true, Socials: true }),
  beforeEach: () => scriptApi({ [GROUP]: { status: 500 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "Games" }));
    await expect(await canvas.findByText("That didn't save. Try again.")).toBeVisible();
    // It goes back as the save's transition ends, just after that's said.
    await waitFor(() => expect(canvas.getByRole("switch", { name: "Games" })).toBeChecked());
  },
};

/** A Social's own, on its page: turned off, it says what still comes. */
export const OneSocialTurnedOff: Story = {
  render: () => <SocialNotificationSwitch socialId="0197a000-0000-7000-8000-000000000001" on />,
  beforeEach: () => scriptApi({ "PUT /socials/{socialId}/notifications": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "Tell me when a week opens or needs players" }));
    await expect(await canvas.findByText("Got it! Your preference is saved.")).toBeVisible();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/notifications", {
      params: { path: { socialId: "0197a000-0000-7000-8000-000000000001" } },
      body: { on: false },
    });
  },
};

/** The session has gone since the page loaded: to sign in. */
export const SignedOut: Story = {
  beforeEach: () => scriptApi({ "PUT /notifications/preference": { status: 401 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith("/login"));
  },
};
