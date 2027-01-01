import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { pictureOf } from "@/lib/draw-picture";
import { weekShareWords as words } from "@/words/social-week-share";
import { CLUB_NIGHT_DRAW } from "./social-story-data";
import { SocialWeekShare } from "./social-week-share";

const meta = {
  title: "Socials/SocialWeekShare",
  component: SocialWeekShare,
  args: {
    url: "https://tennis.example/socials/1/weeks/2026-11-26",
    date: "2026-11-26",
    draw: pictureOf({
      socialName: "Thursday Club Night",
      date: "2026-11-26",
      startTime: "19:00:00",
      endTime: "21:00:00",
      status: "Open",
      draw: CLUB_NIGHT_DRAW,
    }),
  },
} satisfies Meta<typeof SocialWeekShare>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithADraw: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.title }));
    const sheet = within(canvas.getByRole("dialog", { name: words.title }));
    await expect(sheet.getByRole("button", { name: words.picture })).toBeVisible();
    await expect(sheet.getByRole("button", { name: words.link })).toBeVisible();
  },
};

export const BeforeTheDraw: Story = {
  args: { draw: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: words.title })).not.toHaveAttribute("aria-haspopup");
  },
};
