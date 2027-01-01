import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { allModes } from "../../.storybook/modes";
import { socialDrawWords } from "@/words/social-draw";
import { SocialDrawCard } from "./social-draw-card";
import { BUSY_DRAW, BUSY_LIST, CLUB_NIGHT_ID, PLAYERS, courtsOf, roundsIn, weekOf, yours } from "./social-story-data";

/** A busy week's draw, whose layout on a computer storybook-tests/busy-week.spec.ts checks. */
const meta = {
  title: "Socials/SocialDrawCard, busy",
  component: SocialDrawCard,
  args: {
    socialId: CLUB_NIGHT_ID,
    week: weekOf({
      status: "Started",
      courts: courtsOf(1, 2, 3, 4, 5, 6),
      keepScores: true,
      roundMinutes: 20,
      list: BUSY_LIST,
      draw: BUSY_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(BUSY_DRAW, PLAYERS.alex.id) }],
    }),
    manage: false,
    ended: false,
  },
  parameters: { chromatic: { disableSnapshot: false, modes: { light: { disable: true }, wide: allModes.wide } } },
  play: async ({ canvas }) => {
    for (const { round } of BUSY_DRAW.rounds) {
      await expect(
        within(canvas.getByRole("list", { name: socialDrawWords.courts(round), hidden: true })).getAllByRole("listitem", { hidden: true }),
      ).toHaveLength(6);
    }
  },
} satisfies Meta<typeof SocialDrawCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ForMembers: Story = {};

export const ForManagers: Story = { args: { manage: true } };
