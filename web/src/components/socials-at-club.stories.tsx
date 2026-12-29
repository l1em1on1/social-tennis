import { socialWords } from "@/words/socials";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialsAtClub } from "./socials-at-club";
import { CLUB_NIGHT, FRIDAY_MORNINGS, FRIDAY_WEEK, SUMMER_EVENINGS, weekOf } from "./social-story-data";

const meta = {
  title: "Socials/SocialsAtClub",
  component: SocialsAtClub,
  args: {
    club: { id: "00000000-0000-4000-8000-0000000c0001", name: "Riverside Tennis Club" },
    socials: [
      { social: CLUB_NIGHT, week: weekOf() },
      { social: FRIDAY_MORNINGS, week: FRIDAY_WEEK },
      { social: SUMMER_EVENINGS, week: null },
    ],
  },
} satisfies Meta<typeof SocialsAtClub>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Socials: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Riverside Tennis Club", level: 2 })).toBeVisible();
    await expect(canvas.getByRole("region", { name: "Thursday Club Night" })).toBeVisible();
    await expect(canvas.getByRole("region", { name: "Friday Mornings" })).toBeVisible();
    const ended = within(canvas.getByRole("list", { name: socialWords.endedAt("Riverside Tennis Club") }));
    await expect(ended.getByRole("link", { name: "Summer Evenings" })).toHaveAttribute("href", `/socials/${SUMMER_EVENINGS.id}`);
    await expect(canvas.queryByRole("region", { name: "Summer Evenings" })).toBeNull();
  },
};

export const AllEnded: Story = {
  args: { socials: [{ social: SUMMER_EVENINGS, week: null }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialWords.noneRunning("Riverside Tennis Club").title)).toBeVisible();
    await expect(canvas.getByText(socialWords.noneRunning("Riverside Tennis Club").description)).toBeVisible();
    await expect(canvas.queryByText(socialWords.none("Hillside Social Tennis").title)).toBeNull();
    await expect(canvas.getByRole("link", { name: "Summer Evenings" })).toBeVisible();
  },
};

export const NoneYet: Story = {
  args: { club: { id: "00000000-0000-4000-8000-0000000c0002", name: "Hillside Social Tennis" }, socials: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialWords.none("Hillside Social Tennis").title)).toBeVisible();
    await expect(canvas.getByText(socialWords.none("Hillside Social Tennis").description)).toBeVisible();
  },
};
