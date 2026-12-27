import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { browser, subscribes } from "@/lib/__mocks__/push-browser";
import { scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { pushNews, pushWords as words } from "@/words/notifications";
import { PushOfferCard } from "./push-offer-card";

/** What the groups that are on add up to, as the card says it. */
const newsOf = (on: { games?: boolean; socials?: boolean; clubs?: boolean }): string =>
  pushNews({ games: false, socials: false, clubs: false, ...on }) ?? "";

const USER = "00000000-0000-4000-8000-000000000001";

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

export const OfferedForSocials: Story = {
  args: { groups: { games: false, socials: true, managing: null, managingPushed: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: words.offer.title.socials })).toBeVisible();
    await expect(canvas.getByText(words.offer.description(newsOf({ socials: true })))).toBeVisible();
  },
};

export const OfferedForManaging: Story = {
  args: { groups: { games: false, socials: false, managing: true, managingPushed: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: words.offer.title.managing })).toBeVisible();
    await expect(canvas.getByText(words.offer.description(newsOf({ clubs: true })))).toBeVisible();
  },
};

export const TurnedOn: Story = {
  beforeEach: ready("granted", { api: { "PUT /notifications/device": { status: 204 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.offer.turnOn }));
    await expect(await canvas.findByText(words.said.on(newsOf({ games: true, socials: true })))).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const NotAllowed: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.offer.turnOn }));
    await expect(await canvas.findByText(words.said.notAllowed)).toBeVisible();
    await expect(canvas.getByRole("button", { name: words.offer.turnOn })).toBeEnabled();
  },
};

export const SaveFails: Story = {
  beforeEach: ready("granted", { api: { "PUT /notifications/device": { status: 500 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.offer.turnOn }));
    await expect(await canvas.findByText(words.said.failed)).toBeVisible();
  },
};

export const TurnedDown: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.offer.dismiss }));
    await expect(canvas.queryByRole("heading")).toBeNull();
    await expect(localStorage.getItem("push-turned-down")).toBe("1");
  },
};

export const OnAnIPhoneInSafari: Story = {
  beforeEach: () => browser("default", { push: false, userAgent: "iPhone" }),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.cant["home-screen"])).toBeVisible();
    await expect(canvas.queryByRole("button", { name: words.offer.turnOn })).toBeNull();
  },
};

const nothing = (story: Partial<Story>): Story => ({
  ...story,
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull();
  },
});

export const AlreadyOn = nothing({ args: { on: true } });
export const EveryGroupOff = nothing({ args: { groups: { games: false, socials: false, managing: null, managingPushed: false } } });
export const OnlyLeaguesToRun = nothing({
  args: { groups: { games: false, socials: false, managing: true, managingPushed: false } },
});
export const TurnedDownBefore = nothing({ beforeEach: ready("default", { kept: { "push-turned-down": "1" } }) });
export const OnBeforeSigningInAgain = nothing({ beforeEach: ready("granted", { kept: { "push-owner": USER } }) });
export const Blocked = nothing({ beforeEach: ready("denied") });
export const BrowserCant = nothing({ beforeEach: () => browser("default", { push: false }) });
