import { whoForWords } from "@/words/social-options";
import { socialWords, socialSettingsWords } from "@/words/socials";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { SocialNotice } from "@/app/(app)/manage/socials/[socialId]/notices";
import { queryOf } from "@/lib/__mocks__/landed";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialSettingsCard } from "./social-settings-card";
import { courtsOf } from "./social-story-data";

const SOCIAL = {
  id: "00000000-0000-4000-8000-000000000052",
  name: "Friday Mornings",
  weekday: "Friday" as const,
  startTime: "10:00:00",
  endTime: "12:00:00",
  roundMinutes: 20,
  courts: courtsOf(1, 2),
  format: "UpAndDownTheRiver" as const,
  riverStart: "ByLevel" as const,
  singles: "None" as const,
  minLevel: 2,
  maxLevel: 4,
  gender: "Female" as const,
  invitationOnly: false,
  keepScores: true,
  firstDate: "2026-11-06",
  endedAt: null,
};

const meta = {
  title: "Socials/SocialSettingsCard",
  component: SocialSettingsCard,
  args: { social: SOCIAL },
} satisfies Meta<typeof SocialSettingsCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Running: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Fridays, 10:00–12:00")).toBeVisible();
    await expect(canvas.getByText("Up and down the river, by level")).toBeVisible();
    await expect(canvas.getByText("Levels 2–4 · Women")).toBeVisible();
    await expect(canvas.getByRole("link", { name: socialSettingsWords.edit })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: socialSettingsWords.end }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "End Friday Mornings?" });
    await expect(sheet).toHaveTextContent(socialSettingsWords.warning);
    await expect(within(sheet).getByRole("button", { name: socialSettingsWords.endNamed("Friday Mornings") })).toBeVisible();
  },
};

export const InvitationOnly: Story = {
  args: { social: { ...SOCIAL, invitationOnly: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(whoForWords.invited.manager)).toBeVisible();
    await expect(canvas.queryByText("Levels 2–4 · Women")).toBeNull();
  },
};

export const PrivateForMembers: Story = {
  args: { social: { ...SOCIAL, invitationOnly: true }, forMembers: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(whoForWords.invited.member)).toBeVisible();
    await expect(canvas.queryByText(whoForWords.invited.manager)).toBeNull();
  },
};

export const ForMembers: Story = {
  args: { forMembers: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: socialSettingsWords.how })).toBeVisible();
    await expect(canvas.getByText("Levels 2–4 · Women")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

export const EndedForMembers: Story = {
  args: { forMembers: true, social: { ...SOCIAL, endedAt: "2026-11-27T12:00:00Z" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialSettingsWords.endedMember)).toBeVisible();
  },
};

export const Ended: Story = {
  args: { social: { ...SOCIAL, endedAt: "2026-11-27T12:00:00Z" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialWords.ended)).toBeVisible();
    await expect(canvas.getByText(socialSettingsWords.endedManager)).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <SocialNotice query={queryOf(landed)} social={{ ...SOCIAL, endedAt: "2026-11-27T12:00:00Z", runsClub: true }} />
    </div>
  ) : null;
}

export const EndIt: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <SocialSettingsCard {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ "POST /socials/{socialId}/end": { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialSettingsWords.end }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "End Friday Mornings?" });
    await userEvent.click(within(sheet).getByRole("button", { name: socialSettingsWords.endNamed("Friday Mornings") }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Friday Mornings has ended\. Its past weeks stay below\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`/manage/socials/${SOCIAL.id}?notice=social.ended`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};
