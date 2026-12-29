import { socialWords } from "@/words/socials";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialCard } from "./social-card";
import { CLUB_NIGHT, CLUB_NIGHT_ID, FRIDAY_MORNINGS, FRIDAY_WEEK, PLAYERS, weekOf, yours } from "./social-story-data";

const meta = {
  title: "Socials/SocialCard",
  component: SocialCard,
  args: { social: CLUB_NIGHT, week: weekOf() },
} satisfies Meta<typeof SocialCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Replied: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Thursdays, 19:00–21:00 · Anyone");
    await expect(canvas.getByText("Thursday 26 November 2026")).toBeVisible();
    await expect(canvas.getByRole("region")).toHaveTextContent("19:00–21:00 · 1 court");
    await expect(canvas.getByText("Just court 3 this week: the juniors have the rest.")).toBeVisible();
    const replies = within(canvas.getByRole("list", { name: socialWords.replies(CLUB_NIGHT.name) })).getAllByRole("listitem");
    await expect(replies[0]).toHaveTextContent("Alex MorganYou're playing");
    await expect(replies[1]).toHaveTextContent("Sam MorganMaybe");
    await expect(
      canvas.getByRole("link", {
        name: socialWords.weekLink({ action: socialWords.seeWeek, name: CLUB_NIGHT.name, date: "Thursday 26 November 2026" }),
      }),
    ).toHaveAttribute("href", `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`);
    await expect(canvas.getByRole("link", { name: socialWords.allWeeksLink(CLUB_NIGHT.name) })).toHaveAttribute(
      "href",
      `/socials/${CLUB_NIGHT_ID}`,
    );
  },
};

export const ToReply: Story = {
  args: { week: weekOf({ yourPlayers: [yours(PLAYERS.alex, null)] }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No reply yet")).toBeVisible();
    await expect(
      canvas.getByRole("link", {
        name: socialWords.weekLink({ action: socialWords.reply, name: CLUB_NIGHT.name, date: "Thursday 26 November 2026" }),
      }),
    ).toBeVisible();
  },
};

export const KeptOut: Story = {
  args: { social: FRIDAY_MORNINGS, week: FRIDAY_WEEK },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Fridays, 10:00–12:00 · Levels 2–4 · Women");
    const replies = within(canvas.getByRole("list", { name: socialWords.replies(FRIDAY_MORNINGS.name) })).getAllByRole("listitem");
    await expect(replies[0]).toHaveTextContent("Alex MorganNo reply yet");
    await expect(replies[1]).toHaveTextContent("Sam MorganNeeds a level");
  },
};

export const ForWomen: Story = {
  args: { social: FRIDAY_MORNINGS, week: { ...FRIDAY_WEEK, yourPlayers: [yours(PLAYERS.jo, null, { keptOutBy: "Gender" })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("For women")).toBeVisible();
    await expect(
      canvas.getByRole("link", {
        name: socialWords.weekLink({ action: socialWords.seeWeek, name: FRIDAY_MORNINGS.name, date: "Friday 27 November 2026" }),
      }),
    ).toBeVisible();
  },
};

export const Private: Story = {
  args: { social: { ...FRIDAY_MORNINGS, invitationOnly: true }, week: { ...FRIDAY_WEEK, yourPlayers: [yours(PLAYERS.alex, null)] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Fridays, 10:00–12:00 · Private");
  },
};

export const NoWeeks: Story = {
  args: { week: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialWords.noWeeks)).toBeVisible();
    await expect(canvas.getAllByRole("link")).toHaveLength(1);
  },
};
