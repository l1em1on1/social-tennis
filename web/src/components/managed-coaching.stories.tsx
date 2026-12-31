import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { manageCoachingWords as words } from "@/words/coaching";
import { otherReplyWords } from "@/words/replies";
import { ALEX, COACH, JO, MANAGED_IMPROVERS, RIVERSIDE_ID, SAM } from "./coaching-story-data";
import { CoachingTimetable, ManagedCoaches } from "./managed-coaching";
import { ManagedCoachingWeeks } from "./managed-coaching-weeks";

const CANCELLED = "/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/cancelled";
const [NEXT, OFF, LAST] = MANAGED_IMPROVERS.weeks;
const SESSION_PAGE = `/manage/clubs/${RIVERSIDE_ID}/coaching/sessions/${MANAGED_IMPROVERS.id}`;

const meta = {
  title: "Manage/Coaching",
  component: ManagedCoachingWeeks,
  args: { clubId: RIVERSIDE_ID, session: MANAGED_IMPROVERS, others: [{ date: LAST.date, outs: [JO], noReply: [SAM] }] },
} satisfies Meta<typeof ManagedCoachingWeeks>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WhosComing: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(ALEX.name)).toBeVisible();
    await expect(canvas.getByText(words.session.maybes(SAM.name))).toBeVisible();
    await expect(canvas.getByRole("button", { name: `${words.session.bringBack}${words.session.onDay(OFF.date)}` })).toBeVisible();
    await expect(canvas.getByText(words.session.nobody)).toBeVisible();
    await expect(
      canvas.getByRole("list", { name: `${otherReplyWords.out(1)}${words.session.onDay(LAST.date)}`, hidden: true }),
    ).toHaveTextContent(JO.name);
    await expect(
      canvas.getByRole("list", { name: `${otherReplyWords.noReply(1)}${words.session.onDay(LAST.date)}`, hidden: true }),
    ).toHaveTextContent(SAM.name);
  },
};

export const JustToRead: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <CoachingTimetable clubId={RIVERSIDE_ID} sessions={[{ ...MANAGED_IMPROVERS, takesReplies: false }]} />
      <ManagedCoachingWeeks clubId={RIVERSIDE_ID} session={{ ...MANAGED_IMPROVERS, takesReplies: false }} others={[]} />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.nextDay(NEXT.date))).toBeVisible();
    await expect(canvas.getByText("Levels 2–4")).toBeVisible();
    await expect(canvas.getByText(words.session.noReplies.hint)).toBeVisible();
    await expect(canvas.queryByText(ALEX.name)).toBeNull();
    await expect(canvas.queryByText(words.session.nobody)).toBeNull();
    await expect(canvas.getByRole("button", { name: `${words.session.callOff}${words.session.onDay(NEXT.date)}` })).toBeVisible();
  },
};

export const CalledOff: Story = {
  beforeEach: () => scriptApi({ [`PUT ${CANCELLED}`]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: `${words.session.callOff}${words.session.onDay(NEXT.date)}` }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${SESSION_PAGE}?notice=coaching.called-off`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", CANCELLED, {
      params: { path: { clubId: RIVERSIDE_ID, sessionId: MANAGED_IMPROVERS.id, date: NEXT.date } },
    });
  },
};

export const TimetableAndCoaches: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <CoachingTimetable clubId={RIVERSIDE_ID} sessions={[MANAGED_IMPROVERS]} />
      <ManagedCoaches clubId={RIVERSIDE_ID} coaches={[COACH]} />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: MANAGED_IMPROVERS.name })).toHaveAttribute("href", SESSION_PAGE);
    await expect(canvas.getByText(words.next(NEXT.date, "1 coming · 2 places left"))).toBeVisible();
    await expect(canvas.getByRole("link", { name: COACH.name })).toBeVisible();
  },
};

export const NothingYet: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <CoachingTimetable clubId={RIVERSIDE_ID} sessions={[]} />
      <ManagedCoaches clubId={RIVERSIDE_ID} coaches={[]} />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.timetable.none)).toBeVisible();
    await expect(canvas.getByRole("link", { name: words.coaches.add })).toBeVisible();
  },
};
