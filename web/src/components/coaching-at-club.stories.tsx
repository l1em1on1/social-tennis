import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { ErrorState } from "@/components/ui/states";
import { queryOf } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { coachingNotices, coachingWords as words } from "@/words/coaching";
import { followWords } from "@/words/follow";
import { replyWords } from "@/words/replies";
import { CoachingAtClub } from "./coaching-at-club";
import { ALEX, COACH, RIVERSIDE_COACHING, RIVERSIDE_ID, SAM } from "./coaching-story-data";

const WEEK = "/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/players/{playerId}";
const FOLLOW = "/clubs/{clubId}/coaching/sessions/{sessionId}/followers/{playerId}";
const [IMPROVERS] = RIVERSIDE_COACHING.sessions;
const [NEXT, OFF, FULL] = IMPROVERS.weeks;

const meta = {
  title: "Coaching/CoachingAtClub",
  component: CoachingAtClub,
  args: { club: RIVERSIDE_COACHING, players: [ALEX] },
} satisfies Meta<typeof CoachingAtClub>;
export default meta;
type Story = StoryObj<typeof meta>;

const day = (date: string): string => words.onDay(date).trim();
const question = (coming: string, date: string): string => `${coming}${words.onDay(date)}`;

const nextReply = (canvasElement: HTMLElement, coming = words.you.coming): HTMLElement =>
  within(canvasElement).getByRole("group", { name: question(coming, NEXT.date) });

const saidNow = (answer: string): string => `${answer}${replyWords.now}`;

export const YourReply: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reply = within(nextReply(canvasElement));
    await expect(canvas.getByText(words.when(IMPROVERS.weekday, IMPROVERS.startTime, IMPROVERS.endTime))).toBeVisible();
    await expect(canvas.getByText("2 coming · 1 place left")).toBeVisible();
    await expect(reply.getAllByRole("button").map((button) => button.textContent)).toEqual([saidNow("In"), "Maybe", "Out"]);
    await expect(canvas.getByRole("link", { name: new RegExp(`^${words.coaches.email(COACH.name)}`) })).toHaveAttribute(
      "href",
      `mailto:${COACH.email}`,
    );

    await userEvent.click(canvas.getByText(words.laterWeeks));
    // Off: what they said stands, and there's nothing to press.
    await expect(canvas.getByText(day(OFF.date))).toBeVisible();
    await expect(canvas.getByText(words.off)).toBeVisible();
    await expect(canvas.getByText(words.you.said.Maybe)).toBeVisible();
    await expect(canvas.queryByRole("group", { name: question(words.you.coming, OFF.date) })).toBeNull();
    // Full: a Maybe takes no place.
    await expect(canvas.getByText(words.fullAskCoach)).toBeVisible();
    const full = within(canvas.getByRole("group", { name: question(words.you.coming, FULL.date) }));
    await expect(full.getAllByRole("button").map((button) => button.textContent)).toEqual(["Maybe", "Out"]);
  },
};

export const TwoPlayers: Story = {
  args: { players: [ALEX, SAM] },
  play: async ({ canvasElement }) => {
    await expect(
      within(nextReply(canvasElement, words.player(ALEX.name).coming)).getByRole("button", { name: saidNow("In") }),
    ).toBeVisible();
    await expect(within(nextReply(canvasElement, words.player(SAM.name).coming)).getByRole("button", { name: "In" })).toBeVisible();
  },
};

export const FollowingForOneOfTwo: Story = {
  args: { players: [ALEX, SAM] },
  beforeEach: () => scriptApi({ [`PUT ${FOLLOW}`]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("button", { name: `${followWords.unfollow}${followWords.forPlayer(ALEX.name)}` })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: `${followWords.follow}${followWords.forPlayer(SAM.name)}` }));
    await waitFor(() =>
      expect(apiCall).toHaveBeenCalledWith("PUT", FOLLOW, {
        params: { path: { clubId: RIVERSIDE_ID, sessionId: IMPROVERS.id, playerId: SAM.id } },
        body: { following: true },
      }),
    );
  },
};

/** Sam's level isn't one it's for any more: only what they said, or Out, and nothing on the other weeks. */
export const ForOtherLevelsNow: Story = {
  args: {
    club: {
      ...RIVERSIDE_COACHING,
      sessions: [
        {
          ...IMPROVERS,
          yourPlayerIds: [ALEX.id],
          weeks: [{ ...NEXT, yourReplies: [{ playerId: SAM.id, answer: "In" }] }, OFF, FULL],
        },
      ],
    },
    players: [ALEX, SAM],
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Levels 2–4")).toBeVisible();
    const sams = within(nextReply(canvasElement, words.player(SAM.name).coming));
    await expect(sams.getAllByRole("button").map((button) => button.textContent)).toEqual([saidNow("In"), "Out"]);
    await userEvent.click(canvas.getByText(words.laterWeeks));
    await expect(canvas.getByRole("group", { name: question(words.player(ALEX.name).coming, FULL.date) })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: question(words.player(SAM.name).coming, FULL.date) })).toBeNull();
  },
};

export const JustToRead: Story = {
  args: { club: { ...RIVERSIDE_COACHING, sessions: [{ ...IMPROVERS, takesReplies: false }] } },
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.when(IMPROVERS.weekday, IMPROVERS.startTime, IMPROVERS.endTime))).toBeVisible();
    // The week that's off is the only one worth naming.
    await expect(canvas.getByRole("list", { name: words.weeks(IMPROVERS.name) })).toHaveTextContent(`${day(OFF.date)}${words.off}`);
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByText(/coming/)).toBeNull();
  },
};

export const CoachesAlone: Story = {
  args: { club: { ...RIVERSIDE_COACHING, sessions: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.noSessions)).toBeVisible();
  },
};

export const FullWithNoCoachListed: Story = {
  args: { club: { ...RIVERSIDE_COACHING, coaches: [] } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText(words.laterWeeks));
    await expect(canvas.getByText(words.full)).toBeVisible();
  },
};

export const DroppedOut: Story = {
  beforeEach: () => scriptApi({ [`PUT ${WEEK}`]: { status: 204 } }),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(nextReply(canvasElement)).getByRole("button", { name: "Out" }));
    await waitFor(() =>
      expect(apiCall).toHaveBeenCalledWith("PUT", WEEK, {
        params: { path: { clubId: RIVERSIDE_ID, sessionId: IMPROVERS.id, date: NEXT.date, playerId: ALEX.id } },
        body: { answer: "Out" },
      }),
    );
  },
};

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const notice = typeof landed === "string" ? coachingNotices.read(queryOf(landed)) : undefined;
  return notice ? <ErrorState {...notice.words} /> : null;
}

export const LastPlaceGone: Story = {
  args: { players: [SAM] },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <CoachingAtClub {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ [`PUT ${WEEK}`]: { status: 409, body: { type: "week-full" } } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(within(nextReply(canvasElement)).getByRole("button", { name: "In" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(coachingNotices.words.refused["week-full"].description);
    await expect(redirect).toHaveBeenCalledWith("/coaching?notice=coaching.week-full");
  },
};
