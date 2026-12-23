import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ComponentProps, type ReactNode } from "react";
import { expect } from "storybook/test";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { PushDeviceSwitch } from "./push-device-switch";
import { Card } from "./ui/card";

/** A browser that answers as the story says, whatever the one showing it would. Returns the way back. */
function browser(permission: NotificationPermission, { push = true, userAgent = "Android" } = {}): () => void {
  const was = [
    [window, "PushManager"],
    [window, "Notification"],
    [navigator, "userAgent"],
  ].map(([on, name]) => ({ on: on as object, name: name as string, own: Object.getOwnPropertyDescriptor(on, name as string) }));
  if (push) {
    Object.defineProperty(window, "PushManager", { value: function PushManager() {}, configurable: true });
  } else {
    Reflect.deleteProperty(window, "PushManager");
  }
  Object.defineProperty(window, "Notification", { value: { permission, requestPermission: async () => permission }, configurable: true });
  Object.defineProperty(navigator, "userAgent", { value: userAgent, configurable: true });
  return () => {
    for (const { on, name, own } of was) {
      if (own) Object.defineProperty(on, name, own);
      else Reflect.deleteProperty(on, name);
    }
  };
}

const meta = {
  title: "Profiles/PushDeviceSwitch",
  component: PushDeviceSwitch,
  args: { on: false, publicKey: "key", userId: "00000000-0000-4000-8000-000000000001", games: true },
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

/** What would come here is turned off above. */
export const GamesOff: Story = {
  args: { on: true, games: false },
  beforeEach: () => browser("granted"),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("switch")).toHaveAccessibleDescription(
      "Only game dates come here for now, and you've turned Games off above.",
    );
  },
};

/** A service worker whose push service gives a subscription. Returns the way back. */
function subscribes(): () => void {
  const pushManager = {
    getSubscription: async () => null,
    subscribe: async () => ({ toJSON: () => ({ endpoint: "https://push.invalid/1", keys: { p256dh: "p", auth: "a" } }) }),
  };
  const registration = { pushManager };
  Object.defineProperty(navigator, "serviceWorker", {
    value: { register: async () => registration, ready: Promise.resolve(registration), getRegistration: async () => registration },
    configurable: true,
  });
  return () => {
    // Its own is the prototype's, which this uncovers.
    Reflect.deleteProperty(navigator, "serviceWorker");
    localStorage.removeItem("push-owner");
  };
}

/** Its own Games switch in place of the one above it on Profiles. */
function WithGames(args: ComponentProps<typeof PushDeviceSwitch>): ReactNode {
  const [games, setGames] = useState(args.games);
  return (
    <>
      <PushDeviceSwitch {...args} games={games} />
      <button type="button" className="min-h-11" onClick={() => setGames(!games)}>
        Games
      </button>
    </>
  );
}

/** Turned on, it promises only what will come, and keeps to that as Games is turned off and on. */
export const TurnedOn: Story = {
  render: (args) => <WithGames {...args} />,
  beforeEach: () => {
    const undo = [browser("granted"), subscribes(), scriptApi({ "PUT /notifications/device": { status: 204 } })];
    return () => undo.forEach((back) => back());
  },
  play: async ({ canvas, userEvent }) => {
    const promised = "All set! We'll tell you here when a game date's agreed.";
    await userEvent.click(canvas.getByRole("switch"));
    await expect(await canvas.findByText(promised)).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Games" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("This device is on. Turn Games on above to hear about game dates.");

    await userEvent.click(canvas.getByRole("button", { name: "Games" }));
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
