import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { ErrorState } from "@/components/ui/states";
import { queryOf } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { coachingNotices } from "@/words/coaching";
import { CoachingAtClub } from "./coaching-at-club";
import { ALEX, RIVERSIDE_COACHING, RIVERSIDE_ID, SAM } from "./coaching-story-data";

const WEEK = "/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/players/{playerId}";
const [IMPROVERS] = RIVERSIDE_COACHING.sessions;

const meta = {
  title: "Coaching/CoachingAtClub",
  component: CoachingAtClub,
  args: { club: RIVERSIDE_COACHING, players: [ALEX] },
} satisfies Meta<typeof CoachingAtClub>;
export default meta;
type Story = StoryObj<typeof meta>;

export const YoureIn: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("Tuesdays, 19:00–20:30")).toBeVisible();
    await expect(canvas.getByText("2 coming · 1 place left")).toBeVisible();
    await expect(canvas.getByText("You're in")).toBeVisible();
    await expect(canvas.getByRole("link", { name: /^Email Casey Lane/ })).toHaveAttribute("href", "mailto:casey.lane@example.com");

    await userEvent.click(canvas.getByText("Later weeks"));
    await expect(canvas.getByText("Off")).toBeVisible();
    await expect(canvas.getByText("3 coming · Full")).toBeVisible();
    await expect(canvas.getByText("This one's full. Email the coach in case a place comes up.")).toBeVisible();
    // Neither the week that's off nor the full one can be joined.
    await expect(canvas.getAllByRole("button", { name: /^I'm in/ })).toHaveLength(1);
  },
};

export const TwoPlayers: Story = {
  args: { players: [ALEX, SAM] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Alex Morgan is in")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Can't make it for Alex Morgan on Tue 24 Nov" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Sam Morgan's in on Tue 24 Nov" })).toBeVisible();
  },
};

export const CoachesAlone: Story = {
  args: { club: { ...RIVERSIDE_COACHING, sessions: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No days or times yet. Ask the coach what's on.")).toBeVisible();
  },
};

export const FullWithNoCoachListed: Story = {
  args: { club: { ...RIVERSIDE_COACHING, coaches: [] } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("Later weeks"));
    await expect(canvas.getByText("This one's full.")).toBeVisible();
  },
};

export const DroppedOut: Story = {
  beforeEach: () => scriptApi({ [`DELETE ${WEEK}`]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^Can't make it/ }));
    await waitFor(() =>
      expect(apiCall).toHaveBeenCalledWith("DELETE", WEEK, {
        params: { path: { clubId: RIVERSIDE_ID, sessionId: IMPROVERS.id, date: "2026-11-24", playerId: ALEX.id } },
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
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "I'm in on Tue 24 Nov" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/Someone took the last place/);
    await expect(redirect).toHaveBeenCalledWith("/coaching?notice=coaching.week-full");
  },
};
