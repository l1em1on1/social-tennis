import { useState, type ReactElement } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { allModes } from "../../.storybook/modes";
import { socialDrawWords } from "@/words/social-draw";
import { SocialDrawCard } from "./social-draw-card";
import { BUSY_DRAW, BUSY_LIST, busyDraw, CLUB_NIGHT_ID, PLAYERS, courtsOf, roundsIn, weekOf, yours } from "./social-story-data";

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

/** Every round before this one scored, and this one's first `courts` courts. */
const scoredTo = (round: number, courts: number): typeof BUSY_DRAW => ({
  ...BUSY_DRAW,
  rounds: BUSY_DRAW.rounds.map((drawn) => ({
    ...drawn,
    games: drawn.games.map((game) =>
      drawn.round < round || (drawn.round === round && game.court <= courts)
        ? { ...game, score: { side1: 6, side2: 3, version: 1 } }
        : game,
    ),
  })),
});

const LAST_SCORE = "Another score comes in";

/** Round 4 has a court to go, until the button. */
export const LastScoreComesIn: Story = {
  args: { manage: true },
  parameters: { chromatic: { disableSnapshot: true } },
  render: function Render(args): ReactElement {
    const [courts, setCourts] = useState(5);
    return (
      <>
        <button type="button" onClick={() => setCourts(6)}>
          {LAST_SCORE}
        </button>
        <SocialDrawCard {...args} week={{ ...args.week, draw: scoredTo(4, courts) }} />
      </>
    );
  },
};

export const EveryRoundScored: Story = {
  args: { manage: true, week: { ...meta.args.week, draw: scoredTo(6, 6) } },
  parameters: { chromatic: { disableSnapshot: true } },
};

const [, ...OTHERS] = BUSY_LIST.playing;

/** Its first place is empty, with one waiting to fill it. */
export const OnePlaceEmpty: Story = {
  args: { manage: true, week: { ...meta.args.week, list: { ...BUSY_LIST, playing: OTHERS }, draw: busyDraw([null, ...OTHERS]) } },
  parameters: { chromatic: { disableSnapshot: true } },
};
