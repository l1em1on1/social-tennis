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

/**
 * A Social on the Socials tab: its night and who it's for, then its next week, with each of the member's Players'
 * places. Both have replied, so the week's page is to see.
 */
export const Replied: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Thursdays, 19:00–21:00 · Anyone");
    await expect(canvas.getByText("Thursday 26 November 2026")).toBeVisible();
    await expect(canvas.getByRole("region")).toHaveTextContent("19:00–21:00 · 1 court");
    await expect(canvas.getByText("Just court 3 this week: the juniors have the rest.")).toBeVisible();
    const replies = within(canvas.getByRole("list", { name: "Your replies to Thursday Club Night" })).getAllByRole("listitem");
    await expect(replies[0]).toHaveTextContent("Alex MorganYou're playing");
    await expect(replies[1]).toHaveTextContent("Sam MorganMaybe");
    await expect(canvas.getByRole("link", { name: "See the week: Thursday Club Night, Thursday 26 November 2026" })).toHaveAttribute(
      "href",
      `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`,
    );
    await expect(canvas.getByRole("link", { name: "All its weeks: Thursday Club Night" })).toHaveAttribute(
      "href",
      `/socials/${CLUB_NIGHT_ID}`,
    );
  },
};

/** Someone hasn't replied to an open week: "Reply" is the main thing to do. */
export const ToReply: Story = {
  args: { week: weekOf({ yourPlayers: [yours(PLAYERS.alex, null)] }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No reply yet")).toBeVisible();
    await expect(canvas.getByRole("link", { name: /^Reply: Thursday Club Night/ })).toBeVisible();
  },
};

/** For women at levels 2 to 4: Sam has no level, so the card says what keeps them out; Alex can still reply. */
export const KeptOut: Story = {
  args: { social: FRIDAY_MORNINGS, week: FRIDAY_WEEK },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Fridays, 10:00–12:00 · Levels 2–4 · Women");
    const replies = within(canvas.getByRole("list", { name: "Your replies to Friday Mornings" })).getAllByRole("listitem");
    await expect(replies[0]).toHaveTextContent("Alex MorganNo reply yet");
    await expect(replies[1]).toHaveTextContent("Sam MorganNeeds a level");
  },
};

/** Kept out by gender, with nothing to reply to: the card says who it's for, and the week's still there to see. */
export const ForWomen: Story = {
  args: { social: FRIDAY_MORNINGS, week: { ...FRIDAY_WEEK, yourPlayers: [yours(PLAYERS.jo, null, { keptOutBy: "Gender" })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("For women")).toBeVisible();
    await expect(canvas.getByRole("link", { name: /^See the week: Friday Mornings/ })).toBeVisible();
  },
};

/** An invitation-only Social a member's invited to: it reads as private, whatever its limits. */
export const Private: Story = {
  args: { social: { ...FRIDAY_MORNINGS, invitationOnly: true }, week: { ...FRIDAY_WEEK, yourPlayers: [yours(PLAYERS.alex, null)] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Fridays, 10:00–12:00 · Private");
  },
};

/** A Social with no week left to come. */
export const NoWeeks: Story = {
  args: { week: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No weeks to come.")).toBeVisible();
    await expect(canvas.getAllByRole("link")).toHaveLength(1);
  },
};
