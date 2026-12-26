import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { COACHING, nextCoaching } from "@/lib/coaching";
import { coachingWords as words } from "@/words/coaching";
import { ALEX, RIVERSIDE_COACHING, SAM } from "./coaching-story-data";
import { NextCoachingCard } from "./next-coaching-card";

const [IMPROVERS] = RIVERSIDE_COACHING.sessions;
const [NEXT, OFF, FULL, LAST] = IMPROVERS.weeks;

const meta = {
  title: "Home/NextCoachingCard",
  component: NextCoachingCard,
  args: { clubName: RIVERSIDE_COACHING.name, session: IMPROVERS, week: NEXT, answer: "In" },
} satisfies Meta<typeof NextCoachingCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const In: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: words.next.title })).toBeVisible();
    await expect(canvas.getByText(IMPROVERS.name)).toBeVisible();
    await expect(canvas.getByText("Tuesday 24 November 2026, 19:00–20:30")).toBeVisible();
    await expect(canvas.getByText(words.you.said.In)).toBeVisible();
    await expect(canvas.getByRole("link", { name: words.next.see })).toHaveAttribute("href", COACHING);
  },
};

export const MaybeAndOnNow: Story = {
  args: { answer: "Maybe", week: { ...NEXT, started: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.you.said.Maybe)).toBeVisible();
    await expect(canvas.getByText(words.started)).toBeVisible();
  },
};

/** Which week it is: the soonest they're in for or a Maybe, past one they're out of and one that's off. */
export const TheSoonestStillOn: Story = {
  play: async () => {
    const said = (answer: "In" | "Maybe" | "Out"): typeof NEXT.yourReplies => [{ playerId: ALEX.id, answer }];
    const club = (weeks: typeof IMPROVERS.weeks): typeof RIVERSIDE_COACHING => ({
      ...RIVERSIDE_COACHING,
      sessions: [{ ...IMPROVERS, weeks }],
    });
    const later = club([
      { ...NEXT, yourReplies: said("Out") },
      OFF,
      { ...FULL, yourReplies: said("Maybe") },
      { ...LAST, yourReplies: said("In") },
    ]);
    await expect(nextCoaching([later], ALEX.id)).toMatchObject({ week: { date: FULL.date }, answer: "Maybe" });
    await expect(nextCoaching([later, RIVERSIDE_COACHING], ALEX.id)).toMatchObject({ week: { date: NEXT.date }, answer: "In" });
    await expect(nextCoaching([later], SAM.id)).toBeNull();
  },
};
