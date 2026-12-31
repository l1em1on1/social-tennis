import { replyNotices } from "@/words/social-reply-notices";
import { weekNow } from "@/words/social-running";
import { replyWords } from "@/words/replies";
import { socialReplyWords, keptOutLabel } from "@/words/social-replies";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { ReplyNotice } from "@/app/(app)/socials/[socialId]/weeks/[date]/notices";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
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

const singlesName = `${socialReplyWords.singles} ${socialReplyWords.hint}`;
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

const reply = (canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"], name: string): ReturnType<typeof within> =>
  within(canvas.getByRole("region", { name }));

export const Open: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: socialReplyWords.title(2) })).toBeVisible();
    const alex = reply(canvas, "Alex Morgan");
    await expect(alex.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(alex.getByRole("button", { name: `In${replyWords.now}` })).toBeVisible();
    await expect(alex.getByRole("checkbox", { name: singlesName })).not.toBeChecked();
    await expect(reply(canvas, "Sam Morgan").getByText("Maybe", { selector: "span" })).toBeVisible();

    await userEvent.click(alex.getByRole("button", { name: "Maybe" }));
    await expect(alex.getByRole("button", { name: "Maybe" })).toHaveAttribute("aria-busy", "true");
    await expect(alex.getByRole("button", { name: /^In/ })).toBeDisabled();
    await expect(alex.getByRole("button", { name: "Out" })).not.toHaveAttribute("aria-busy");
  },
};

export const Waiting: Story = {
  args: { players: [yours(PLAYERS.ella, "In", { singles: true })] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: socialReplyWords.title(1) })).toBeVisible();
    await expect(canvas.getByText(socialReplyWords.waiting(1))).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: singlesName })).toBeChecked();
  },
};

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
    await expect(canvas.getByText(socialReplyWords.filling)).toBeVisible();
    await expect(canvas.getByText("Not enough in for a court yet: four make one.")).toBeVisible();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
  },
};

export const KeptOut: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { ...NotEnoughYet.args, players: FRIDAY_WEEK.yourPlayers },
  play: async ({ canvas }) => {
    const alex = reply(canvas, "Alex Morgan");
    await expect(alex.getByText(socialReplyWords.yet)).toBeVisible();
    await expect(alex.getAllByRole("button")).toHaveLength(3);
    const sam = reply(canvas, "Sam Morgan");
    await expect(sam.getByText("Needs a level")).toBeVisible();
    await expect(
      sam.getByText("This one's for women at levels 2 to 4, and you haven't got a level yet. A club manager sets levels."),
    ).toBeVisible();
    await expect(sam.queryByRole("button")).toBeNull();
  },
};

export const KeptOutButIn: Story = {
  args: { ...NotEnoughYet.args, singles: "Allowed", players: [yours(PLAYERS.jo, "In", { keptOutBy: "Gender" })] },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("This one's for women at levels 2 to 4. If you drop out, only a manager can put you back."),
    ).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: singlesName })).not.toBeChecked();
    await expect(canvas.getAllByRole("button").map((button) => button.textContent)).toEqual([`In${replyWords.now}`, "Out"]);
  },
};

export const NotInvited: Story = {
  args: { ...NotEnoughYet.args, players: [yours(PLAYERS.alex, null), yours(PLAYERS.sam, null, { keptOutBy: "NotInvited" })] },
  play: async ({ canvas }) => {
    const sam = canvas.getByRole("region", { name: PLAYERS.sam.name });
    await expect(within(sam).getByText(keptOutLabel({ limit: "NotInvited", gender: null }))).toBeVisible();
    await expect(within(sam).getByText("A private social, for invited members only. Its managers send the invitations.")).toBeVisible();
    await expect(within(sam).queryByRole("button")).toBeNull();
    await expect(within(canvas.getByRole("region", { name: PLAYERS.alex.name })).getByRole("button", { name: "In" })).toBeVisible();
  },
};

export const UnderWay: Story = {
  args: { status: "Started" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's under way, so replies are closed.")).toBeVisible();
    await expect(canvas.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const Played: Story = {
  args: {
    status: "Ended",
    players: [yours(PLAYERS.alex, "In"), yours(PLAYERS.ella, "In", { singles: true }), yours(PLAYERS.sam, null)],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(weekNow("Ended", false, false))).toBeVisible();
    await expect(reply(canvas, "Alex Morgan").getByText(socialReplyWords.played)).toBeVisible();
    await expect(reply(canvas, "Ella Grant").getByText(socialReplyWords.missed)).toBeVisible();
    await expect(reply(canvas, "Sam Morgan").getByText("No reply", { exact: true })).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const Cancelled: Story = {
  args: {
    status: "Cancelled",
    players: [yours(PLAYERS.alex, "In"), yours(PLAYERS.ella, "In", { singles: true }), yours(PLAYERS.sam, "Maybe")],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's off this week, so replies are closed.")).toBeVisible();
    await expect(reply(canvas, "Alex Morgan").getByText(socialReplyWords.off, { exact: true })).toBeVisible();
    await expect(reply(canvas, "Ella Grant").getByText(socialReplyWords.off, { exact: true })).toBeVisible();
    await expect(reply(canvas, "Sam Morgan").getByText("Maybe", { exact: true })).toBeVisible();
    await expect(canvas.queryByText(/You're playing|Waiting:|Not enough in/)).toBeNull();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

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
    await expect(alex.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(alex.queryByRole("list")).toBeNull();
    await expect(alex.queryByText(/Round 1/)).toBeNull();
    await expect(reply(canvas, "Ella Grant").getByText(socialReplyWords.waiting(1))).toBeVisible();
  },
};

export const DrawnAfterADropOut: Story = {
  args: {
    courts: courtsOf(1, 2),
    list: EMPTY_PLACE_LIST,
    draw: EMPTY_PLACE_DRAW,
    players: [{ ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(EMPTY_PLACE_DRAW, PLAYERS.ella.id) }],
  },
  play: async ({ canvas }) => {
    const ella = reply(canvas, "Ella Grant");
    await expect(ella.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(ella.queryByText(/Waiting/)).toBeNull();
  },
};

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
    await expect(alex.getByText(socialReplyWords.playing)).toBeVisible();
    await expect(alex.queryByRole("button")).toBeNull();
  },
};

export const NotOpenYet: Story = {
  args: { status: "Upcoming", players: [yours(PLAYERS.alex, null)] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It opens for replies when the week before it ends.")).toBeVisible();
    await expect(canvas.getByText(socialReplyWords.yet)).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

const REPLY = "PUT /socials/{socialId}/sessions/{date}/replies/{playerId}";
const PAGE = `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`;
const repliedWith =
  (answer: Reply): (() => () => void) =>
  () =>
    scriptApi({
      "GET /auth/me": {
        status: 200,
        body: {
          userId: "u1",
          email: "alex@example.test",
          admin: false,
          manages: false,
          managesClub: false,
          managesSocials: false,
          managesCoaching: false,
        },
      },
      "GET /players": {
        status: 200,
        body: { players: [PLAYERS.alex, PLAYERS.sam].map((player) => ({ ...player, gender: null, clubs: [] })) },
      },
      [REPLY]: answer,
    });

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <ReplyNotice query={queryOf(landed)} players={[yours(PLAYERS.alex, "Maybe"), yours(PLAYERS.sam, "Maybe")]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialReplies {...args} />
  </div>
);

export const Replied: Story = {
  render: landing,
  beforeEach: repliedWith({ status: 204 }),
  play: async ({ canvas, userEvent }) => {
    const alex = reply(canvas, "Alex Morgan");
    await userEvent.click(alex.getByRole("checkbox", { name: singlesName }));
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

const replyRefused = (answer: Reply, notice: string, says: string): Story => ({
  render: landing,
  beforeEach: repliedWith(answer),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(reply(canvas, "Sam Morgan").getByRole("button", { name: "In" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${PLAYERS.sam.id}&notice=reply.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const ReplyRefused = replyRefused(
  { status: 409, body: { type: "no-level" } },
  "no-level",
  refusalText(replyNotices.words.refused["no-level"](PLAYERS.sam.name)),
);

export const ReplyChanged = replyRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  refusalText(replyNotices.words.refused.changed(PLAYERS.sam.name)),
);

export const ReplyOutOfDate = replyRefused(
  { status: 400, body: { errors: { happyToPlaySingles: ["This week has no singles."] } } },
  "changed",
  refusalText(replyNotices.words.refused.changed(PLAYERS.sam.name)),
);
