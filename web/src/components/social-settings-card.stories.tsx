import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { SocialNotice } from "@/app/(app)/manage/socials/[socialId]/notices";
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

/** A Social running: its settings in words, changed on a page of their own, and ending behind a sheet. */
export const Running: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Fridays, 10:00–12:00")).toBeVisible();
    await expect(canvas.getByText("Up and down the river, by level")).toBeVisible();
    await expect(canvas.getByText("Levels 2–4 · Women")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Change the settings" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "End the social" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "End Friday Mornings?" });
    await expect(sheet).toHaveTextContent("There's no undoing it.");
    await expect(within(sheet).getByRole("button", { name: "End Friday Mornings" })).toBeVisible();
  },
};

/** Invitation only: it's for those invited, whatever its limits. */
export const InvitationOnly: Story = {
  args: { social: { ...SOCIAL, invitationOnly: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Invited members")).toBeVisible();
    await expect(canvas.queryByText("Levels 2–4 · Women")).toBeNull();
  },
};

/** Invitation only, on the members' page: it reads as private, the word members see. */
export const PrivateForMembers: Story = {
  args: { social: { ...SOCIAL, invitationOnly: true }, forMembers: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Private")).toBeVisible();
    await expect(canvas.queryByText("Invited members")).toBeNull();
  },
};

/** As members see it: how it runs and who it's for, and nothing of its managers'. */
export const ForMembers: Story = {
  args: { forMembers: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "How it runs" })).toBeVisible();
    await expect(canvas.getByText("Levels 2–4 · Women")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

/** Ended, as members see it: its past weeks are still there. */
export const EndedForMembers: Story = {
  args: { forMembers: true, social: { ...SOCIAL, endedAt: "2026-11-27T12:00:00Z" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's ended. Its past weeks are still here, with their lists.")).toBeVisible();
  },
};

/** Ended: its settings as they were, and nothing to change. */
export const Ended: Story = {
  args: { social: { ...SOCIAL, endedAt: "2026-11-27T12:00:00Z" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Ended")).toBeVisible();
    await expect(canvas.getByText("It's ended, so nothing about it changes now.")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

/** Where the real `endSocial` landed (ADR-0042), as the Social's page, ended, reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <SocialNotice
        query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)}
        social={{ ...SOCIAL, endedAt: "2026-11-27T12:00:00Z", runsClub: true }}
      />
    </div>
  ) : null;
}

/**
 * Ended from its sheet: the whole app refreshes, and its page says so. That page is snapshotted from e2e, so this takes
 * no snapshot.
 */
export const EndIt: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <SocialSettingsCard {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ "POST /socials/{socialId}/end": { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "End the social" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "End Friday Mornings?" });
    await userEvent.click(within(sheet).getByRole("button", { name: "End Friday Mornings" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Friday Mornings has ended\. Its past weeks stay below\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`/manage/socials/${SOCIAL.id}?notice=social.ended`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};
