import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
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

/** A Social running (#15): its settings in words, changed on a page of their own, and ending behind a sheet. */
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

/** As members see it (#15 PR 4b): how it runs and who it's for, and nothing of its managers'. */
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
