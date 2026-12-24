import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ComponentProps, type ReactNode } from "react";
import { expect } from "storybook/test";
import { browser, subscribes } from "@/lib/__mocks__/push-browser";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { PushDeviceSwitch } from "./push-device-switch";
import { Card } from "./ui/card";

const meta = {
  title: "Profiles/PushDeviceSwitch",
  component: PushDeviceSwitch,
  args: {
    on: false,
    publicKey: "key",
    userId: "00000000-0000-4000-8000-000000000001",
    groups: { games: true, socials: true, managing: null },
  },
  beforeEach: () => browser("default"),
  // As Profiles shows it, on its card.
  decorators: [
    (Story) => (
      <Card title="Notifications">
        <Story />
      </Card>
    ),
  ],
} satisfies Meta<typeof PushDeviceSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = { args: { on: true }, beforeEach: () => browser("granted") };

/** Only what's on above comes here, so that's all it says. */
export const GamesOff: Story = {
  args: { on: true, groups: { games: false, socials: true, managing: null } },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(
      "We'll tell you here when there's news of a social week you're on the list for. It won't say who's playing.",
    );
  },
};

export const SocialsOff: Story = {
  args: { groups: { games: true, socials: false, managing: null } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription("Hear when there's news of your games, even with the app closed.");
  },
};

/** What would come here is all turned off above. */
export const BothOff: Story = {
  args: { on: true, groups: { games: false, socials: false, managing: null } },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(
      "Nothing comes here until you pick something to hear about above.",
    );
  },
};

/** Its own Games and Socials switches in place of those above it on Profiles. */
function WithGroups(args: ComponentProps<typeof PushDeviceSwitch>): ReactNode {
  const [{ games, socials, managing }, setGroups] = useState(args.groups);
  return (
    <>
      <PushDeviceSwitch {...args} groups={{ games, socials, managing }} />
      <button type="button" className="min-h-11" onClick={() => setGroups({ games: !games, socials, managing })}>
        Games
      </button>
      <button type="button" className="min-h-11" onClick={() => setGroups({ games, socials: !socials, managing })}>
        Socials
      </button>
    </>
  );
}

/** Turned on, it promises only what will come, and keeps to that as Games and Socials are turned off and on. */
export const TurnedOn: Story = {
  render: (args) => <WithGroups {...args} />,
  beforeEach: () => {
    const undo = [browser("granted"), subscribes(), scriptApi({ "PUT /notifications/device": { status: 204 } })];
    return () => undo.forEach((back) => back());
  },
  play: async ({ canvas, userEvent }) => {
    const promised = "All set! We'll tell you here when there's news of your games, or of a social week you're on the list for.";
    await userEvent.click(canvas.getByRole("switch"));
    await expect(await canvas.findByText(promised)).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Games" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "All set! We'll tell you here when there's news of a social week you're on the list for.",
    );

    await userEvent.click(canvas.getByRole("button", { name: "Socials" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "This device is on. Pick something to hear about above, and we'll tell you here.",
    );

    await userEvent.click(canvas.getByRole("button", { name: "Games" }));
    await userEvent.click(canvas.getByRole("button", { name: "Socials" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(promised);
  },
};

/** The browser asked, and the member closed the question without allowing it. */
export const NotAllowed: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "Notifications on this device" }));
    await expect(await canvas.findByText(/They're still off/)).toBeVisible();
    await expect(canvas.getByRole("switch")).not.toBeChecked();
  },
};

export const Blocked: Story = { beforeEach: () => browser("denied") };

export const OnAnIPhoneInSafari: Story = {
  beforeEach: () => browser("default", { push: false, userAgent: "iPhone" }),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/add the app to your Home Screen first/)).toBeVisible();
    await expect(canvas.queryByRole("switch")).toBeNull();
  },
};

export const BrowserCant: Story = { beforeEach: () => browser("default", { push: false }) };
