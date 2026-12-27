import type { ReactElement } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { notificationWords } from "@/words/notifications";
import { Card } from "./ui/card";
import { NotificationGroupSwitches, NotificationSwitch, SocialNotificationSwitch } from "./notification-switch";

const { switches: words } = notificationWords;
const GROUP = "PUT /notifications/preference/groups/{group}";

const meta = {
  title: "Profiles/NotificationSwitch",
  component: NotificationSwitch,
  args: { on: true },
  // As Profiles shows it, on its card.
  decorators: [
    (Story) => (
      <Card title={notificationWords.title}>
        <Story />
      </Card>
    ),
  ],
} satisfies Meta<typeof NotificationSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

const withGroups = (on: { Games: boolean; Socials: boolean; Managing?: boolean }): ReactElement => (
  <div className="flex flex-col gap-4">
    <NotificationSwitch on />
    <NotificationGroupSwitches on={{ Leagues: true, Managing: null, ...on }} />
  </div>
);

export const On: Story = { render: () => withGroups({ Games: true, Socials: true }) };

export const Off: Story = { args: { on: false } };

export const ForManagers: Story = { render: () => withGroups({ Games: true, Socials: true, Managing: true }) };

export const OneGroupOff: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => withGroups({ Games: true, Socials: false }),
};

/** Storybook's saves never finish, so the spinner stays. */
export const TappedTwice: Story = {
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole("switch", { name: words.all.label });
    await expect(toggle).toBeChecked();

    await userEvent.click(toggle);
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toHaveAccessibleDescription(words.all.hint.off);

    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
    await expect(toggle).toHaveAttribute("aria-busy", "true");
    // Nothing is said until the last tap's save answers.
    await expect(canvas.getByRole("status")).toBeEmptyDOMElement();
  },
};

export const GroupTurnedOff: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => withGroups({ Games: true, Socials: true }),
  beforeEach: () => scriptApi({ [GROUP]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: words.groups.Socials.label }));
    await expect(await canvas.findByText(words.saved)).toBeVisible();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/notifications/preference/groups/{group}", {
      params: { path: { group: "Socials" } },
      body: { on: false },
    });
    await expect(canvas.getByRole("switch", { name: words.groups.Games.label })).toBeChecked();
  },
};

export const GroupFails: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => withGroups({ Games: true, Socials: true }),
  beforeEach: () => scriptApi({ [GROUP]: { status: 500 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: words.groups.Games.label }));
    await expect(await canvas.findByText(words.failed)).toBeVisible();
    // It goes back as the save's transition ends, just after that's said.
    await waitFor(() => expect(canvas.getByRole("switch", { name: words.groups.Games.label })).toBeChecked());
  },
};

export const OneSocialTurnedOff: Story = {
  render: () => <SocialNotificationSwitch socialId="0197a000-0000-7000-8000-000000000001" on />,
  beforeEach: () => scriptApi({ "PUT /socials/{socialId}/notifications": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: words.social.label }));
    await expect(await canvas.findByText(words.saved)).toBeVisible();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/notifications", {
      params: { path: { socialId: "0197a000-0000-7000-8000-000000000001" } },
      body: { on: false },
    });
  },
};

export const SignedOut: Story = {
  beforeEach: () => scriptApi({ "PUT /notifications/preference": { status: 401 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith("/login"));
  },
};
