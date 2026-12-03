import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { allModes } from "../../.storybook/modes";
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
  // From md the cards sit two by two (#225).
  parameters: { chromatic: { modes: { light: allModes.light, dark: allModes.dark, desktop: allModes.desktop } } },
} satisfies Meta<typeof SocialsAtClub>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's Socials on the Socials tab (#15): each running one as a card, then those ended, each opening its page. */
export const Socials: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Riverside Tennis Club", level: 2 })).toBeVisible();
    await expect(canvas.getByRole("region", { name: "Thursday Club Night" })).toBeVisible();
    await expect(canvas.getByRole("region", { name: "Friday Mornings" })).toBeVisible();
    const ended = within(canvas.getByRole("list", { name: "Ended socials at Riverside Tennis Club" }));
    await expect(ended.getByRole("link", { name: "Summer Evenings" })).toHaveAttribute("href", `/socials/${SUMMER_EVENINGS.id}`);
    await expect(canvas.queryByRole("region", { name: "Summer Evenings" })).toBeNull();
  },
};

/** A Club whose Socials have all ended: none running, rather than none yet, above the ended ones (#332 review). */
export const AllEnded: Story = {
  args: { socials: [{ social: SUMMER_EVENINGS, week: null }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No socials running")).toBeVisible();
    await expect(canvas.getByText("When a new one starts at Riverside Tennis Club, it shows up here.")).toBeVisible();
    await expect(canvas.queryByText("No socials yet")).toBeNull();
    await expect(canvas.getByRole("link", { name: "Summer Evenings" })).toBeVisible();
  },
};

/** A Club with none yet. */
export const NoneYet: Story = {
  args: { club: { id: "00000000-0000-4000-8000-0000000c0002", name: "Hillside Social Tennis" }, socials: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No socials yet")).toBeVisible();
    await expect(canvas.getByText("When a social starts at Hillside Social Tennis, it shows up here.")).toBeVisible();
  },
};
