import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialWeekActions } from "./social-week-actions";

const meta = {
  title: "Socials/SocialWeekActions",
  component: SocialWeekActions,
  args: { socialId: "00000000-0000-4000-8000-000000000051", date: "2026-12-10", status: "Upcoming", ended: false },
} satisfies Meta<typeof SocialWeekActions>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A week to come, not open yet (#15): open it early, change it, or cancel it, behind a sheet. */
export const NotOpenYet: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("button", { name: "Open it early" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Change this week" })).toHaveAttribute(
      "href",
      "/manage/socials/00000000-0000-4000-8000-000000000051/weeks/2026-12-10/edit",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Cancel this week" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Cancel this week?" });
    await expect(sheet).toHaveTextContent("its list stays as it was, in case you bring it back");
    await expect(within(sheet).getByRole("button", { name: "Cancel the week" })).toBeVisible();
  },
};

/** The open week: no opening it again. */
export const Open: Story = {
  args: { status: "Open" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Open it early" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Cancel this week" })).toBeVisible();
  },
};

/** A cancelled week: bring it back, list and all. */
export const Cancelled: Story = {
  args: { status: "Cancelled" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Bring it back" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Cancel this week" })).toBeNull();
  },
};

/** Under way: its settings stay (#120), so there's nothing here; the week's line says what can still change. */
export const UnderWay: Story = {
  args: { status: "Started" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

/*
 * The real `openSocialWeek`, `cancelSocialWeek` and `uncancelSocialWeek` (#288, ADR-0042), with the API's reply
 * scripted. They land on the week's page for its managers, which is snapshotted from e2e, so these render what it says
 * above its cards, and take no snapshot.
 */
const PAGE = `/manage/socials/${meta.args.socialId}/weeks/${meta.args.date}`;
const OPEN = "PUT /socials/{socialId}/sessions/{date}/open";
const noSnapshot = { chromatic: { disableSnapshot: true } };

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** Where the action landed, as the week's page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} ins={[]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialWeekActions {...args} />
  </div>
);

/** The whole app refreshed, and the week's page says this. */
async function landedOn(canvas: Play["canvas"], query: string, says: RegExp) {
  await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
  await expect(redirect).toHaveBeenCalledWith(`${PAGE}${query}`);
  await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
}

/** Opened early. */
export const OpenedEarly: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [OPEN]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open it early" }));
    await landedOn(canvas, "?notice=week.opened", /^Done! This week is open for replies now, and you can add to its list\.$/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/open", {
      params: { path: { socialId: meta.args.socialId, date: meta.args.date } },
    });
  },
};

/** Cancelled, from its sheet. */
export const CancelIt: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ "PUT /socials/{socialId}/sessions/{date}/cancelled": { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Cancel this week" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Cancel this week?" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Cancel the week" }));
    await landedOn(canvas, "?notice=week.cancelled", /^Done! This week is off\. Its list stays, in case you bring it back\.$/);
  },
};

/** Brought back. */
export const BringItBack: Story = {
  args: Cancelled.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ "DELETE /socials/{socialId}/sessions/{date}/cancelled": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Bring it back" }));
    await landedOn(canvas, "?notice=week.back", /^All set! This week is back on, list and all\.$/);
  },
};

/** The week is gone: a lost race, back to its page, refreshed, saying nothing. */
export const WeekGone: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [OPEN]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open it early" }));
    await landedOn(canvas, "", /^$/);
  },
};

/** Opening it refused: back to the week's page, unrefreshed, saying why. */
const openRefused = (type: string, notice: string, says: RegExp): Story => ({
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [OPEN]: { status: 409, body: { type } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open it early" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** Another manager cancelled it meanwhile: the API's type has words of its own. */
export const OpenRefused = openRefused(
  "session-cancelled",
  "week.session-cancelled",
  /^That week didn't openIt's cancelled\. Bring it back first, then open it\.$/,
);

/** Refused by a type the page has no words for: things moved. */
export const OpenChanged = openRefused(
  "something-new",
  "week.changed",
  /^That didn't saveThings moved while you were looking\. Have a look and try again\.$/,
);
