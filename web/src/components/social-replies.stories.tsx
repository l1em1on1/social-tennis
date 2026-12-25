import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { ReplyNotice } from "@/app/(app)/socials/[socialId]/weeks/[date]/notices";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { SocialReplies } from "./social-replies";
import {
  CLUB_NIGHT_DRAW,
  CLUB_NIGHT_ID,
  CLUB_NIGHT_LIST,
  EMPTY_PLACE_DRAW,
  EMPTY_PLACE_LIST,
  FRIDAY_ID,
  FRIDAY_WEEK,
  PLAYERS,
  RIVER_DRAW,
  RIVER_LIST,
  courtsOf,
  roundsIn,
  yours,
} from "./social-story-data";

const ANYONE = { minLevel: null, maxLevel: null, gender: null };
const WOMEN_2_TO_4 = { minLevel: 2, maxLevel: 4, gender: "Female" as const };

const meta = {
  title: "Socials/SocialReplies",
  component: SocialReplies,
  // Club Night's open week: one court, singles allowed. Alex plays; Sam, on the same login, is a Maybe.
  args: {
    socialId: CLUB_NIGHT_ID,
    date: "2026-11-26",
    status: "Open",
    ended: false,
    singles: "Allowed",
    courts: courtsOf(3),
    list: CLUB_NIGHT_LIST,
    draw: null,
    limits: ANYONE,
    players: [yours(PLAYERS.alex, "In"), yours(PLAYERS.sam, "Maybe")],
  },
} satisfies Meta<typeof SocialReplies>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One Player's part of the card. */
const reply = (canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"], name: string): ReturnType<typeof within> =>
  within(canvas.getByRole("region", { name }));

/**
 * An open week, for two Players on one login: each says In, Maybe or Out, with the singles tick, and where they
 * stand. A tap shows it's working on that answer alone, and holds the others.
 */
export const Open: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: "Your replies" })).toBeVisible();
    const alex = reply(canvas, "Alex Morgan");
    await expect(alex.getByText("You're playing")).toBeVisible();
    await expect(alex.getByRole("button", { name: "In (your reply now)" })).toBeVisible();
    await expect(alex.getByRole("checkbox", { name: /Happy to play singles/ })).not.toBeChecked();
    await expect(reply(canvas, "Sam Morgan").getByText("Maybe", { selector: "span" })).toBeVisible();

    await userEvent.click(alex.getByRole("button", { name: "Maybe" }));
    await expect(alex.getByRole("button", { name: "Maybe" })).toHaveAttribute("aria-busy", "true");
    await expect(alex.getByRole("button", { name: /^In/ })).toBeDisabled();
    await expect(alex.getByRole("button", { name: "Out" })).not.toHaveAttribute("aria-busy");
  },
};

/** Waiting for a place: every court is full, and Ella is first in line. Her singles tick stays as she left it. */
export const Waiting: Story = {
  args: { players: [yours(PLAYERS.ella, "In", { singles: true })] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Your reply" })).toBeVisible();
    await expect(canvas.getByText("Waiting: 1st")).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: /Happy to play singles/ })).toBeChecked();
  },
};

/**
 * In, with a court free but too few to fill it: on Friday Mornings' early week, Nia's in with Ella, and they wait for
 * two more. No singles there, so no tick.
 */
export const NotEnoughYet: Story = {
  args: {
    socialId: FRIDAY_ID,
    date: FRIDAY_WEEK.date,
    singles: "None",
    courts: courtsOf(1, 2),
    list: FRIDAY_WEEK.list,
    limits: WOMEN_2_TO_4,
    players: [yours(PLAYERS.nia, "In")],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("You're in")).toBeVisible();
    await expect(canvas.getByText("Not enough in for a court yet: four make one.")).toBeVisible();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
  },
};

/**
 * Kept out by the limits: Alex can reply to Friday Mornings, Sam can't without a level, and sees who it's for, with
 * no buttons at all.
 */
export const KeptOut: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { ...NotEnoughYet.args, players: FRIDAY_WEEK.yourPlayers },
  play: async ({ canvas }) => {
    const alex = reply(canvas, "Alex Morgan");
    await expect(alex.getByText("No reply yet")).toBeVisible();
    await expect(alex.getAllByRole("button")).toHaveLength(3);
    const sam = reply(canvas, "Sam Morgan");
    await expect(sam.getByText("Needs a level")).toBeVisible();
    await expect(
      sam.getByText("This one's for women at levels 2 to 4, and you haven't got a level yet. A club manager sets levels."),
    ).toBeVisible();
    await expect(sam.queryByRole("button")).toBeNull();
  },
};

/**
 * Kept out by gender, but a manager put them on the list: they can drop out, and only a manager can put them back.
 * Their own answer is still theirs to send again, with the singles tick where singles are allowed, but not the other
 * of In and Maybe.
 */
export const KeptOutButIn: Story = {
  args: { ...NotEnoughYet.args, singles: "Allowed", players: [yours(PLAYERS.jo, "In", { keptOutBy: "Gender" })] },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("This one's for women at levels 2 to 4. If you drop out, only a manager can put you back."),
    ).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: /Happy to play singles/ })).not.toBeChecked();
    await expect(canvas.getAllByRole("button").map((button) => button.textContent)).toEqual(["In (your reply now)", "Out"]);
  },
};

/** One of their Players isn't invited to an invitation-only social: no reply to give, and who sends the invitations. */
export const NotInvited: Story = {
  args: { ...NotEnoughYet.args, players: [yours(PLAYERS.alex, null), yours(PLAYERS.sam, null, { keptOutBy: "NotInvited" })] },
  play: async ({ canvas }) => {
    const sam = canvas.getByRole("region", { name: PLAYERS.sam.name });
    await expect(within(sam).getByText("Private")).toBeVisible();
    await expect(within(sam).getByText("A private social, for invited members only. Its managers send the invitations.")).toBeVisible();
    await expect(within(sam).queryByRole("button")).toBeNull();
    await expect(within(canvas.getByRole("region", { name: PLAYERS.alex.name })).getByRole("button", { name: "In" })).toBeVisible();
  },
};

/** Under way: replies are closed, and each Player's place stays shown. */
export const UnderWay: Story = {
  args: { status: "Started" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's under way, so replies are closed.")).toBeVisible();
    await expect(canvas.getByText("You're playing")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** Played: who played, who didn't get a place, and no reply is just that, with nothing to come. */
export const Played: Story = {
  args: {
    status: "Ended",
    players: [yours(PLAYERS.alex, "In"), yours(PLAYERS.ella, "In", { singles: true }), yours(PLAYERS.sam, null)],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's been played.")).toBeVisible();
    await expect(reply(canvas, "Alex Morgan").getByText("You played")).toBeVisible();
    await expect(reply(canvas, "Ella Grant").getByText("Didn't get a place")).toBeVisible();
    await expect(reply(canvas, "Sam Morgan").getByText("No reply", { exact: true })).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/**
 * Cancelled: no replies, the answers kept for when it's back on. Nobody is playing, or waiting for a place, on a week
 * that's off: whoever's in reads that it's off.
 */
export const Cancelled: Story = {
  args: {
    status: "Cancelled",
    players: [yours(PLAYERS.alex, "In"), yours(PLAYERS.ella, "In", { singles: true }), yours(PLAYERS.sam, "Maybe")],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's off this week, so replies are closed.")).toBeVisible();
    await expect(reply(canvas, "Alex Morgan").getByText("It's off", { exact: true })).toBeVisible();
    await expect(reply(canvas, "Ella Grant").getByText("It's off", { exact: true })).toBeVisible();
    await expect(reply(canvas, "Sam Morgan").getByText("Maybe", { exact: true })).toBeVisible();
    await expect(canvas.queryByText(/You're playing|Waiting:|Not enough in/)).toBeNull();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/**
 * The draw's made: Alex plays, by the draw. Their rounds are their night's cards in the draw, so the reply card says
 * where they stand, and no more. Ella, not in the draw, waits first.
 */
export const Drawn: Story = {
  args: {
    draw: CLUB_NIGHT_DRAW,
    players: [
      { ...yours(PLAYERS.alex, "In"), rounds: roundsIn(CLUB_NIGHT_DRAW, PLAYERS.alex.id) },
      yours(PLAYERS.ella, "In", { singles: true }),
    ],
  },
  play: async ({ canvas }) => {
    const alex = reply(canvas, "Alex Morgan");
    await expect(alex.getByText("You're playing")).toBeVisible();
    await expect(alex.queryByRole("list")).toBeNull();
    await expect(alex.queryByText(/Round 1/)).toBeNull();
    await expect(reply(canvas, "Ella Grant").getByText("Waiting: 1st")).toBeVisible();
  },
};

/**
 * After someone left with nobody waiting, the draw keeps its places: Ella holds one, though the list's cut by the
 * courts leaves her waiting, so she's playing, by the draw.
 */
export const DrawnAfterADropOut: Story = {
  args: {
    courts: courtsOf(1, 2),
    list: EMPTY_PLACE_LIST,
    draw: EMPTY_PLACE_DRAW,
    players: [{ ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(EMPTY_PLACE_DRAW, PLAYERS.ella.id) }],
  },
  play: async ({ canvas }) => {
    const ella = reply(canvas, "Ella Grant");
    await expect(ella.getByText("You're playing")).toBeVisible();
    await expect(ella.queryByText(/Waiting/)).toBeNull();
  },
};

/** The river under way, round 1 drawn: Alex plays, and the reply is closed. */
export const DrawnInTheRiver: Story = {
  args: {
    ...NotEnoughYet.args,
    status: "Started",
    list: RIVER_LIST,
    draw: RIVER_DRAW,
    players: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_DRAW, PLAYERS.alex.id) }],
  },
  play: async ({ canvas }) => {
    const alex = reply(canvas, "Alex Morgan");
    await expect(alex.getByText("You're playing")).toBeVisible();
    await expect(alex.queryByRole("button")).toBeNull();
  },
};

/** Not open yet: it opens when the week before it ends. */
export const NotOpenYet: Story = {
  args: { status: "Upcoming", players: [yours(PLAYERS.alex, null)] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It opens for replies when the week before it ends.")).toBeVisible();
    await expect(canvas.getByText("No reply yet")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/*
 * The real `replyToSocialWeek` (ADR-0042), with the API's reply scripted, for a login that holds Alex and Sam. It
 * lands on the week's page for members, so these render what it says above its cards.
 */
const REPLY = "PUT /socials/{socialId}/sessions/{date}/replies/{playerId}";
const PAGE = `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`;
/** Has the API answer a reply like this, for a login holding Alex and Sam. */
const repliedWith =
  (answer: Reply): (() => () => void) =>
  () =>
    scriptApi({
      "GET /auth/me": {
        status: 200,
        body: { userId: "u1", email: "alex@example.test", admin: false, manages: false, managesClub: false, managesSocials: false },
      },
      "GET /players": {
        status: 200,
        body: { players: [PLAYERS.alex, PLAYERS.sam].map((player) => ({ ...player, gender: null, clubs: [] })) },
      },
      [REPLY]: answer,
    });

/** Where the action landed, as the week's page reads the redirect's query: both Players are Maybes there now. */
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <ReplyNotice
        query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)}
        players={[yours(PLAYERS.alex, "Maybe"), yours(PLAYERS.sam, "Maybe")]}
      />
    </div>
  ) : null;
}

/** The replies, with what's said where a write lands. */
const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialReplies {...args} />
  </div>
);

/** Alex says Maybe, and would play singles: the whole app refreshes, and the page says where they stand. */
export const Replied: Story = {
  render: landing,
  beforeEach: repliedWith({ status: 204 }),
  play: async ({ canvas, userEvent }) => {
    const alex = reply(canvas, "Alex Morgan");
    await userEvent.click(alex.getByRole("checkbox", { name: /Happy to play singles/ }));
    await userEvent.click(alex.getByRole("button", { name: "Maybe" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(/^Got it! Alex Morgan is a maybe\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${PLAYERS.alex.id}&notice=reply.saved`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/replies/{playerId}", {
      params: { path: { socialId: CLUB_NIGHT_ID, date: "2026-11-26", playerId: PLAYERS.alex.id } },
      body: { answer: "Maybe", happyToPlaySingles: true },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Sam's reply refused: back to the week's page, unrefreshed, saying whose it was, and why. */
const replyRefused = (answer: Reply, notice: string, says: RegExp): Story => ({
  render: landing,
  beforeEach: repliedWith(answer),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(reply(canvas, "Sam Morgan").getByRole("button", { name: "In" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${PLAYERS.sam.id}&notice=reply.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** The Social set levels meanwhile, and Sam has none: the API's type has words of its own. */
export const ReplyRefused = replyRefused(
  { status: 409, body: { type: "no-level" } },
  "no-level",
  /^Sam Morgan's reply didn't saveThis social is for set levels, and this player hasn't got one yet\. A club manager sets levels\.$/,
);

/** Refused by a type the page has no words for: things moved. */
export const ReplyChanged = replyRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  /^Sam Morgan's reply didn't saveThings moved while you were replying\. Have a look and try again\.$/,
);

/** The week dropped singles meanwhile (a 400): things moved too. */
export const ReplyOutOfDate = replyRefused(
  { status: 400, body: { errors: { happyToPlaySingles: ["This week has no singles."] } } },
  "changed",
  /^Sam Morgan's reply didn't saveThings moved while you were replying\. Have a look and try again\.$/,
);
