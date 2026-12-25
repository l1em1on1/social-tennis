import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { expect, mocked } from "storybook/test";
import { browser, subscribes } from "@/lib/__mocks__/push-browser";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { PushDeviceSwitch } from "./push-device-switch";
import { Card } from "./ui/card";
import { Switch } from "./ui/switch";

const meta = {
  title: "Profiles/PushDeviceSwitch",
  component: PushDeviceSwitch,
  args: {
    on: false,
    publicKey: "key",
    userId: "00000000-0000-4000-8000-000000000001",
    groups: { games: true, socials: true, managing: null, managingPushed: false },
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
  args: { on: true, groups: { games: false, socials: true, managing: null, managingPushed: false } },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(
      "We'll tell you here when there's news of your socials. It won't say who's playing.",
    );
  },
};

export const SocialsOff: Story = {
  args: { groups: { games: true, socials: false, managing: null, managingPushed: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription("Hear when there's news of your games, even with the app closed.");
  },
};

/** What would come here is all turned off above. */
export const BothOff: Story = {
  args: { on: true, groups: { games: false, socials: false, managing: null, managingPushed: false } },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(
      "Nothing comes here until you pick something to hear about above.",
    );
  },
};

/** Under the Games and Socials switches, as on Profiles, which shows this device on once it's saved. */
function UnderGroups({ on: startsOn, groups: startsWith, ...args }: ComponentProps<typeof PushDeviceSwitch>): ReactNode {
  const [on, setOn] = useState(startsOn);
  const [groups, setGroups] = useState(startsWith);
  useEffect(() => {
    mocked(revalidatePath).mockImplementation(() => setOn(true));
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <GroupSwitch label="Games" on={groups.games} onToggle={() => setGroups({ ...groups, games: !groups.games })} />
      <GroupSwitch label="Socials" on={groups.socials} onToggle={() => setGroups({ ...groups, socials: !groups.socials })} />
      <PushDeviceSwitch {...args} on={on} groups={groups} />
    </div>
  );
}

/** A group's switch, as Profiles shows it above this one, without the saving. */
function GroupSwitch({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }): ReactNode {
  const hintId = useId();
  return (
    <div className="flex flex-col gap-2 border-l-2 border-border pl-4">
      <Switch label={label} on={on} saving={false} hintId={hintId} onToggle={onToggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {on ? "You'll hear about these." : "You won't hear about these."}
      </p>
    </div>
  );
}

/** Turned on, it promises only what will come, and keeps to that as Games and Socials are turned off and on. */
export const TurnedOn: Story = {
  render: (args) => <UnderGroups {...args} />,
  beforeEach: () => {
    const undo = [browser("granted"), subscribes(), scriptApi({ "PUT /notifications/device": { status: 204 } })];
    return () => undo.forEach((back) => back());
  },
  play: async ({ canvas, userEvent }) => {
    const promised = "All set! We'll tell you here when there's news of your games, or of your socials.";
    const device = canvas.getByRole("switch", { name: "Notifications on this device" });
    await userEvent.click(device);
    await expect(await canvas.findByText(promised)).toBeVisible();
    await expect(device).toBeChecked();

    await userEvent.click(canvas.getByRole("switch", { name: "Games" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("All set! We'll tell you here when there's news of your socials.");

    await userEvent.click(canvas.getByRole("switch", { name: "Socials" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "This device is on. Pick something to hear about above, and we'll tell you here.",
    );

    await userEvent.click(canvas.getByRole("switch", { name: "Games" }));
    await userEvent.click(canvas.getByRole("switch", { name: "Socials" }));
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
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => browser("default", { push: false, userAgent: "iPhone" }),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/add the app to your Home Screen first/)).toBeVisible();
    await expect(canvas.queryByRole("switch")).toBeNull();
  },
};

export const BrowserCant: Story = { beforeEach: () => browser("default", { push: false }) };
