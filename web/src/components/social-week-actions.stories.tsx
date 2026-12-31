import { socialRunningWords } from "@/words/social-running";
import { socialWeekNotices } from "@/words/social-week-notices";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialWeekActions } from "./social-week-actions";

const meta = {
  title: "Socials/SocialWeekActions",
  component: SocialWeekActions,
  args: { socialId: "00000000-0000-4000-8000-000000000051", date: "2026-12-10", status: "Upcoming", ended: false },
} satisfies Meta<typeof SocialWeekActions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NotOpenYet: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("button", { name: socialRunningWords.open })).toBeVisible();
    await expect(canvas.getByRole("link", { name: socialRunningWords.edit })).toHaveAttribute(
      "href",
      "/manage/socials/00000000-0000-4000-8000-000000000051/weeks/2026-12-10/edit",
    );
    await userEvent.click(canvas.getByRole("button", { name: socialRunningWords.cancel }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: socialRunningWords.cancelTitle });
    await expect(sheet).toHaveTextContent("its list stays as it was, in case you bring it back");
    await expect(within(sheet).getByRole("button", { name: socialRunningWords.cancelConfirm })).toBeVisible();
  },
};

export const Open: Story = {
  args: { status: "Open" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: socialRunningWords.open })).toBeNull();
    await expect(canvas.getByRole("button", { name: socialRunningWords.cancel })).toBeVisible();
  },
};

export const Cancelled: Story = {
  args: { status: "Cancelled" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: socialRunningWords.restore })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: socialRunningWords.cancel })).toBeNull();
  },
};

export const UnderWay: Story = {
  args: { status: "Started" },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

const PAGE = `/manage/socials/${meta.args.socialId}/weeks/${meta.args.date}`;
const OPEN = "PUT /socials/{socialId}/sessions/{date}/open";
type Play = Parameters<NonNullable<Story["play"]>>[0];

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={queryOf(landed)} ins={[]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialWeekActions {...args} />
  </div>
);

async function landedOn(canvas: Play["canvas"], query: string, says: string | RegExp): Promise<void> {
  await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
  await expect(redirect).toHaveBeenCalledWith(`${PAGE}${query}`);
  await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
}

export const OpenedEarly: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [OPEN]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialRunningWords.open }));
    await landedOn(canvas, "?notice=week.opened", socialWeekNotices.words.done.opened);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/open", {
      params: { path: { socialId: meta.args.socialId, date: meta.args.date } },
    });
  },
};

export const CancelIt: Story = {
  render: landing,
  beforeEach: () => scriptApi({ "PUT /socials/{socialId}/sessions/{date}/cancelled": { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialRunningWords.cancel }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: socialRunningWords.cancelTitle });
    await userEvent.click(within(sheet).getByRole("button", { name: socialRunningWords.cancelConfirm }));
    await landedOn(canvas, "?notice=week.cancelled", socialWeekNotices.words.done.cancelled);
  },
};

export const BringItBack: Story = {
  args: Cancelled.args,
  render: landing,
  beforeEach: () => scriptApi({ "DELETE /socials/{socialId}/sessions/{date}/cancelled": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialRunningWords.restore }));
    await landedOn(canvas, "?notice=week.back", socialWeekNotices.words.done.back);
  },
};

export const WeekGone: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [OPEN]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialRunningWords.open }));
    await landedOn(canvas, "", /^$/);
  },
};

const openRefused = (type: string, notice: string, says: string | RegExp): Story => ({
  render: landing,
  beforeEach: () => scriptApi({ [OPEN]: { status: 409, body: { type } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialRunningWords.open }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const OpenRefused = openRefused(
  "session-cancelled",
  "week.session-cancelled",
  refusalText(socialWeekNotices.words.refused["session-cancelled"]),
);

export const OpenChanged = openRefused("something-new", "week.changed", refusalText(socialWeekNotices.words.refused.changed));
