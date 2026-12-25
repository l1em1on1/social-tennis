import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { browser, subscribes } from "@/lib/__mocks__/push-browser";
import { scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { PushOfferCard } from "./push-offer-card";

const USER = "00000000-0000-4000-8000-000000000001";

/** A browser that can, with nothing turned on or down in it yet, unless `kept` says. */
const ready =
  (
    permission: NotificationPermission,
    { kept = {}, api = {} }: { kept?: Record<string, string>; api?: ApiScript } = {},
  ): (() => () => void) =>
  () => {
    const undo = [browser(permission), subscribes(), scriptApi(api)];
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value);
    return () => undo.forEach((back) => back());
  };

const meta = {
  title: "Home/PushOfferCard",
  component: PushOfferCard,
  args: { on: false, publicKey: "key", userId: USER, groups: { games: true, socials: true, managing: null, managingPushed: false } },
  beforeEach: ready("default"),
} satisfies Meta<typeof PushOfferCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Offered: Story = {};

/** It offers only what would come. */
export const OfferedForSocials: Story = {
  args: { groups: { games: false, socials: true, managing: null, managingPushed: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Know if your social's off" })).toBeVisible();
    await expect(canvas.getByText(/^We can tell you on this device when there's news of your socials, even/)).toBeVisible();
  },
};

/** With Games and Socials off, a manager still hears what waits on them. */
export const OfferedForManaging: Story = {
  args: { groups: { games: false, socials: false, managing: true, managingPushed: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Know when you're needed" })).toBeVisible();
    await expect(
      canvas.getByText(
        /^We can tell you on this device when someone asks to join a club you look after, or a social you run is short of players, even/,
      ),
    ).toBeVisible();
  },
};

/** Turned on, it says so, and stays to say it. */
export const TurnedOn: Story = {
  beforeEach: ready("granted", { api: { "PUT /notifications/device": { status: 204 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Turn on notifications" }));
    await expect(
      await canvas.findByText("All set! We'll tell you here when there's news of your games, or of your socials."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** The browser asked, and the member closed the question without allowing it. */
export const NotAllowed: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Turn on notifications" }));
    await expect(await canvas.findByText(/They're still off/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Turn on notifications" })).toBeEnabled();
  },
};

export const SaveFails: Story = {
  beforeEach: ready("granted", { api: { "PUT /notifications/device": { status: 500 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Turn on notifications" }));
    await expect(await canvas.findByText("That didn't save. Try again.")).toBeVisible();
  },
};

/** Turned down, it goes, and the browser remembers. */
export const TurnedDown: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "No thanks" }));
    await expect(canvas.queryByRole("heading")).toBeNull();
    await expect(localStorage.getItem("push-turned-down")).toBe("1");
  },
};

export const OnAnIPhoneInSafari: Story = {
  beforeEach: () => browser("default", { push: false, userAgent: "iPhone" }),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/add the app to your Home Screen first/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Turn on notifications" })).toBeNull();
  },
};

/** Nothing to offer, so nothing shows. */
const nothing = (story: Partial<Story>): Story => ({
  ...story,
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull();
  },
});

export const AlreadyOn = nothing({ args: { on: true } });
export const EveryGroupOff = nothing({ args: { groups: { games: false, socials: false, managing: null, managingPushed: false } } });
/** A League's news stays in the app, so someone who only runs Leagues isn't offered it here. */
export const OnlyLeaguesToRun = nothing({
  args: { groups: { games: false, socials: false, managing: true, managingPushed: false } },
});
export const TurnedDownBefore = nothing({ beforeEach: ready("default", { kept: { "push-turned-down": "1" } }) });
/** Signed in again: PushDeviceKeeper is about to give the API this browser's subscription. */
export const OnBeforeSigningInAgain = nothing({ beforeEach: ready("granted", { kept: { "push-owner": USER } }) });
export const Blocked = nothing({ beforeEach: ready("denied") });
export const BrowserCant = nothing({ beforeEach: () => browser("default", { push: false }) });
