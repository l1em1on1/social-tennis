import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { stageNotices } from "@/words/league-notices";
import { closeNotices, stageCloseWords } from "@/words/stage-close";
import { queryOf } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { closeStage } from "@/lib/actions/league-stages";
import { StageCloseForm, type StageCloseFormProps } from "./stage-close-form";

const team = (
  teamId: string,
  name: string,
  rank: number,
  record: string,
  withdrawn = false,
): StageCloseFormProps["divisions"][number]["teams"][number] => ({ teamId, name, rank, record, withdrawn });

const meta = {
  title: "Forms/StageCloseForm",
  component: StageCloseForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    stageNumber: 1,
    stageEnd: "2026-11-30",
    leagueEnd: "2027-03-31",
    // Division 2's Game wasn't played: Omar and Tom are tied for who goes up.
    divisions: [
      { number: 1, teams: [team("a", "Josh Lee", 1, "1–0, +4"), team("b", "Ravi Rao", 2, "0–1, -4")], ties: [] },
      { number: 2, teams: [team("c", "Omar Ali", 1, "0–0, 0"), team("d", "Tom Reid", 1, "0–0, 0")], ties: [["c", "d"]] },
    ],
    waiting: [{ teamId: "e", name: "Dev Shah" }],
    replaceable: [{ teamId: "e", name: "Dev Shah" }],
    foursomes: false,
    nextStage: { startDate: "2026-12-01", endDate: "2026-12-31" },
  },
} satisfies Meta<typeof StageCloseForm>;
export default meta;
type Story = StoryObj<typeof meta>;

type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const order = (canvas: Canvas, division: number): HTMLElement[] =>
  within(canvas.getByRole("list", { name: `Division ${division} order` })).getAllByRole("listitem");

export const Proposed: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(order(canvas, 1)[1]).toHaveTextContent("Ravi Rao · 0–1, -4▼ to Division 2");
    await expect(order(canvas, 2)[0]).toHaveTextContent("Omar Ali · 0–0, 0, tied▲ to Division 1");
    await expect(canvas.getByLabelText(stageCloseWords.starts)).toHaveValue("2026-12-01");
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" })).toBeEnabled();
  },
};

export const TieOrdered: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("button", { name: "Move Josh Lee up" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Move Omar Ali up" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Move Tom Reid up" }));
    await expect(order(canvas, 2)[0]).toHaveTextContent("Tom Reid · 0–0, 0, tied▲ to Division 1");
    await expect(order(canvas, 2)[1]).toHaveTextContent("Omar Ali · 0–0, 0, tiedstays");
  },
};

export const TeamWithdrawn: Story = {
  args: {
    divisions: [
      {
        number: 1,
        teams: [team("a", "Ann Cole", 1, "2–0, +8"), team("b", "Bob Hart", 2, "1–1, 0"), team("c", "Cat Moss", 3, "0–2, -8", true)],
        ties: [],
      },
      {
        number: 2,
        teams: [team("d", "Dan Ford", 1, "2–0, +8"), team("e", "Eve Lane", 2, "1–1, 0"), team("f", "Fay Wood", 3, "0–2, -8")],
        ties: [],
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(order(canvas, 1)[2]).toHaveTextContent("Cat Moss · 0–2, -8leaves");
    await expect(order(canvas, 1)[1]).toHaveTextContent("Bob Hart · 1–1, 0stays");
    await expect(order(canvas, 2)[0]).toHaveTextContent("Dan Ford · 2–0, +8▲ to Division 1");
    // Nobody named yet: the place goes, and the Division is one smaller.
    await expect(canvas.getByLabelText("Cat Moss's place")).toHaveValue("");
    await expect(canvas.getByText("In Division 2 next Stage.")).toBeVisible();
  },
};

export const ReplacementNamed: Story = {
  args: TeamWithdrawn.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("Cat Moss's place"), "Dev Shah");
    await expect(order(canvas, 1)[2]).toHaveTextContent("Cat Moss · 0–2, -8replaced");
    await expect(canvas.getByText("Dev Shah starts Stage 2 in Division 2.")).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: "Dev Shah" })).toBeDisabled();
  },
};

export const JoinerCantReplace: Story = {
  args: TeamWithdrawn.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Dev Shah" }));
    await expect(canvas.getByRole("option", { name: "Dev Shah" })).toBeDisabled();
  },
};

export const FoursomesReplacement: Story = {
  args: {
    ...TeamWithdrawn.args,
    foursomes: true,
    waiting: [],
    replaceable: [{ teamId: "g", name: "Ivy Park" }],
  },
  play: async ({ canvas }) => {
    const place = canvas.getByLabelText("Cat Moss's place");
    await expect(place).toBeRequired();
    await expect(within(place).getByRole("option", { name: stageCloseWords.pick })).toBeInTheDocument();
    await expect(canvas.getByText(stageCloseWords.playerHint)).toBeVisible();
  },
};

export const TeamJoining: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Dev Shah" }));
    await expect(canvas.getByRole("group", { name: stageCloseWords.waiting })).toHaveTextContent(
      "Ticked Teams start Stage 2 at the bottom of Division 2.",
    );
  },
};

export const LastStage: Story = {
  args: { nextStage: null, waiting: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("note")).toHaveTextContent(stageCloseWords.last("31 Mar 2027"));
    await expect(canvas.queryByLabelText(stageCloseWords.starts)).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: stageCloseWords.endLeague(1) })).toBeEnabled();
  },
};

export const FoursomesNobodyWaiting: Story = {
  args: { ...TeamWithdrawn.args, foursomes: true, waiting: [], replaceable: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(stageCloseWords.nobody)).toBeVisible();
    await expect(canvas.getByText(stageCloseWords.add)).toBeVisible();
    await expect(canvas.getByRole("button", { name: stageCloseWords.next(1) })).toBeDisabled();
  },
};

export const DivisionTooSmall: Story = {
  args: {
    divisions: [{ number: 1, teams: [team("a", "Ann Cole", 1, "1–0, +4"), team("b", "Bob Hart", 2, "0–1, -4", true)], ties: [] }],
    waiting: [],
    replaceable: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Division 1 would have one Team")).toBeVisible();
    await expect(canvas.getByText(stageCloseWords.none)).toBeVisible();
    await expect(canvas.getByRole("button", { name: stageCloseWords.next(1) })).toBeDisabled();
  },
};

export const DivisionTooSmallUntilReplaced: Story = {
  args: { ...DivisionTooSmall.args, waiting: [{ teamId: "e", name: "Dev Shah" }], replaceable: [{ teamId: "e", name: "Dev Shah" }] },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(stageCloseWords.replace)).toBeVisible();
    await userEvent.selectOptions(canvas.getByLabelText("Bob Hart's place"), "Dev Shah");
    await expect(canvas.queryByText("Division 1 would have one Team")).toBeNull();
    await expect(canvas.getByRole("button", { name: stageCloseWords.next(1) })).toBeEnabled();
  },
};

export const DivisionTooSmallJoinerTicked: Story = {
  args: {
    divisions: [
      { number: 1, teams: [team("a", "Ann Cole", 1, "1–0, +4", true), team("b", "Bob Hart", 2, "0–1, -4")], ties: [] },
      { number: 2, teams: [team("c", "Cat Moss", 1, "1–0, +4"), team("d", "Dan Ford", 2, "0–1, -4")], ties: [] },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("Division 1 would have one Team")).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: "Dev Shah" }));
    await expect(canvas.getByText(stageCloseWords.freeTeam)).toBeVisible();
    await expect(canvas.getByRole("button", { name: stageCloseWords.next(1) })).toBeDisabled();
  },
};

const LEAGUE = "00000000-0000-4000-8000-000000000001";
const teamId = (n: number): string => `00000000-0000-4000-8000-0000000000${n}`;
const SENT = {
  divisions: [
    { number: 1, teams: [team(teamId(11), "Josh Lee", 1, "1–0, +4"), team(teamId(12), "Ravi Rao", 2, "0–1, -4")], ties: [] },
    { number: 2, teams: [team(teamId(21), "Omar Ali", 1, "1–0, +2"), team(teamId(22), "Tom Reid", 2, "0–1, -2")], ties: [] },
  ],
  waiting: [],
  replaceable: [],
};
const CLOSE = "POST /leagues/{leagueId}/close";
const closeIt = (canvas: Canvas, userEvent: Parameters<NonNullable<Story["play"]>>[0]["userEvent"]): Promise<void> =>
  userEvent.click(canvas.getByRole("button", { name: stageCloseWords.next(1) }));

/** It closed: the whole app refreshes, then the League's page says so. */
export const Closed: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}?notice=stage.closed`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/leagues/{leagueId}/close", {
      params: { path: { leagueId: LEAGUE } },
      body: {
        divisions: [
          [teamId(11), teamId(12)],
          [teamId(21), teamId(22)],
        ],
        joining: [],
        nextStartDate: "2026-12-01",
        nextEndDate: "2026-12-31",
        replacements: [],
      },
    });
    await expect(revalidatePath).toHaveBeenCalledOnce();
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    // Refreshed first, so the page it lands on reads the League as closed.
    await expect(mocked(revalidatePath).mock.invocationCallOrder[0]).toBeLessThan(mocked(redirect).mock.invocationCallOrder[0]);
    const notice = stageNotices.read(queryOf(landed));
    await expect(notice?.words({ ended: false, stage: { number: 2, startDate: "2026-12-01", endDate: "2026-12-31" } })).toBe(
      "Done! Stage 1 is closed, and Stage 2 runs 1 Dec 2026 – 31 Dec 2026.",
    );
  },
};

export const DatesRefused: Story = {
  args: { ...SENT, waiting: [{ teamId: teamId(31), name: "Dev Shah" }], nextStage: { startDate: "2026-11-30", endDate: "2026-12-31" } },
  beforeEach: () =>
    scriptApi({
      [CLOSE]: { status: 400, body: { errors: {}, codes: { nextStartDate: [{ code: "next-stage-too-soon", date: "2026-12-01" }] } } },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Dev Shah" }));
    await closeIt(canvas, userEvent);
    await waitFor(() =>
      expect(canvas.getByLabelText(stageCloseWords.starts)).toHaveAccessibleDescription(
        /The next Stage starts after this one ends: on 1 Dec 2026 or later\./,
      ),
    );
    await expect(canvas.getByLabelText(stageCloseWords.starts)).toHaveValue("2026-11-30");
    await expect(canvas.getByRole("checkbox", { name: "Dev Shah" })).toBeChecked();
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(redirect).not.toHaveBeenCalled();
  },
};

export const ThingsChanged: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "standings-changed" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?start=2026-12-01&end=2026-12-31&notice=close.standings-changed`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words.title).toBe(stageCloseWords.failed);
  },
};

export const GameUnscored: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "stage-queue-not-empty" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?notice=close.stage-queue-not-empty`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words).toEqual(closeNotices.words.refused["stage-queue-not-empty"]);
  },
};

/**
 * Each type a rule names has a story, so one dropped from its list falls
 * through to the generic notice and fails here.
 */
export const LeagueChanged: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "league-changed" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?start=2026-12-01&end=2026-12-31&notice=close.league-changed`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words.title).toBe(stageCloseWords.failed);
  },
};

export const PartnerLeaving: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "partner-leaving" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?notice=close.partner-leaving`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words).toEqual(closeNotices.words.refused["partner-leaving"]);
  },
};

export const ClosedAlready: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "stage-closed" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}`));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Called as the form would, since it throws. */
export const CloseFails: Story = {
  args: SENT,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 500 } }),
  play: async () => {
    const form = new FormData();
    form.set("leagueId", LEAGUE);
    form.append("division", `${teamId(11)},${teamId(12)}`);
    await expect(closeStage({ errors: {} }, form)).rejects.toThrow(`POST /leagues/${LEAGUE}/close failed with 500`);
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(redirect).not.toHaveBeenCalled();
  },
};
