import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { expect, mocked } from "storybook/test";
import { browser, subscribes } from "@/lib/__mocks__/push-browser";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { notificationWords, pushNews, pushWords as words } from "@/words/notifications";
import { PushDeviceSwitch } from "./push-device-switch";
import { Card } from "./ui/card";
import { Switch } from "./ui/switch";

const { groups: groupWords } = notificationWords.switches;

/** What the groups that are on add up to, as the switch says it. */
const newsOf = (on: { games?: boolean; socials?: boolean }): string =>
  pushNews({ games: false, socials: false, clubs: false, ...on }) ?? "";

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
      <Card title={notificationWords.title}>
        <Story />
      </Card>
    ),
  ],
} satisfies Meta<typeof PushDeviceSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = { args: { on: true }, beforeEach: () => browser("granted") };

export const GamesOff: Story = {
  args: { on: true, groups: { games: false, socials: true, managing: null, managingPushed: false } },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(words.hint.on(newsOf({ socials: true })));
  },
};

export const SocialsOff: Story = {
  args: { groups: { games: true, socials: false, managing: null, managingPushed: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(words.hint.off(newsOf({ games: true })));
  },
};

export const BothOff: Story = {
  args: { on: true, groups: { games: false, socials: false, managing: null, managingPushed: false } },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(words.hint.noGroups);
  },
};

function UnderGroups({ on: startsOn, groups: startsWith, ...args }: ComponentProps<typeof PushDeviceSwitch>): ReactNode {
  const [on, setOn] = useState(startsOn);
  const [groups, setGroups] = useState(startsWith);
  useEffect(() => {
    mocked(revalidatePath).mockImplementation(() => setOn(true));
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <GroupSwitch label={groupWords.Games.label} on={groups.games} onToggle={() => setGroups({ ...groups, games: !groups.games })} />
      <GroupSwitch
        label={groupWords.Socials.label}
        on={groups.socials}
        onToggle={() => setGroups({ ...groups, socials: !groups.socials })}
      />
      <PushDeviceSwitch {...args} on={on} groups={groups} />
    </div>
  );
}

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

export const TurnedOn: Story = {
  render: (args) => <UnderGroups {...args} />,
  beforeEach: () => {
    const undo = [browser("granted"), subscribes(), scriptApi({ "PUT /notifications/device": { status: 204 } })];
    return () => undo.forEach((back) => back());
  },
  play: async ({ canvas, userEvent }) => {
    const promised = words.said.on(newsOf({ games: true, socials: true }));
    const device = canvas.getByRole("switch", { name: words.label });
    await userEvent.click(device);
    await expect(await canvas.findByText(promised)).toBeVisible();
    await expect(device).toBeChecked();

    await userEvent.click(canvas.getByRole("switch", { name: groupWords.Games.label }));
    await expect(canvas.getByRole("status")).toHaveTextContent(words.said.on(newsOf({ socials: true })));

    await userEvent.click(canvas.getByRole("switch", { name: groupWords.Socials.label }));
    await expect(canvas.getByRole("status")).toHaveTextContent(words.said.onWithNoGroups);

    await userEvent.click(canvas.getByRole("switch", { name: groupWords.Games.label }));
    await userEvent.click(canvas.getByRole("switch", { name: groupWords.Socials.label }));
    await expect(canvas.getByRole("status")).toHaveTextContent(promised);
  },
};

export const NotAllowed: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: words.label }));
    await expect(await canvas.findByText(words.said.notAllowed)).toBeVisible();
    await expect(canvas.getByRole("switch")).not.toBeChecked();
  },
};

export const Blocked: Story = { beforeEach: () => browser("denied") };

export const OnAnIPhoneInSafari: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => browser("default", { push: false, userAgent: "iPhone" }),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.cant["home-screen"])).toBeVisible();
    await expect(canvas.queryByRole("switch")).toBeNull();
  },
};

export const BrowserCant: Story = { beforeEach: () => browser("default", { push: false }) };
