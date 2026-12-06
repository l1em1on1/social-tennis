import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { closeNotices } from "@/app/(app)/manage/leagues/[leagueId]/close/notices";
import { stageNotices } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { closeStage } from "@/lib/actions";
import { StageCloseForm } from "./stage-close-form";

const team = (teamId: string, name: string, rank: number, record: string, withdrawn = false) => ({ teamId, name, rank, record, withdrawn });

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

const order = (canvas: Canvas, division: number) =>
  within(canvas.getByRole("list", { name: `Division ${division} order` })).getAllByRole("listitem");

/** Where everyone goes: Ravi down, Omar up for now, and the next Stage's dates proposed. */
export const Proposed: Story = {
  play: async ({ canvas }) => {
    await expect(order(canvas, 1)[1]).toHaveTextContent("Ravi Rao · 0–1, -4▼ to Division 2");
    await expect(order(canvas, 2)[0]).toHaveTextContent("Omar Ali · 0–0, 0, tied▲ to Division 1");
    await expect(canvas.getByLabelText("Starts")).toHaveValue("2026-12-01");
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" })).toBeEnabled();
  },
};

/** The Manager orders the tie: Tom goes up instead. Only the tied Teams have arrows. */
export const TieOrdered: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("button", { name: "Move Josh Lee up" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Move Omar Ali up" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Move Tom Reid up" }));
    await expect(order(canvas, 2)[0]).toHaveTextContent("Tom Reid · 0–0, 0, tied▲ to Division 1");
    await expect(order(canvas, 2)[1]).toHaveTextContent("Omar Ali · 0–0, 0, tiedstays");
  },
};

/**
 * Cat has withdrawn (#21). She leaves from the place she would have gone down to, so Bob stays, and Dan still comes up.
 */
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

/** Dev, waiting, takes Cat's place: where Cat would have gone, Division 2; he can't also join at the bottom. */
export const ReplacementNamed: Story = {
  args: TeamWithdrawn.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("Cat Moss's place"), "Dev Shah");
    await expect(order(canvas, 1)[2]).toHaveTextContent("Cat Moss · 0–2, -8replaced");
    await expect(canvas.getByText("Dev Shah starts Stage 2 in Division 2.")).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: "Dev Shah" })).toBeDisabled();
  },
};

/** A waiting Team ticked to join can't also take a place. */
export const JoinerCantReplace: Story = {
  args: TeamWithdrawn.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Dev Shah" }));
    await expect(canvas.getByRole("option", { name: "Dev Shah" })).toBeDisabled();
  },
};

/** Foursomes: a Player who withdrew must be replaced, so the choice starts at "Pick a player" and is required. */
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
    await expect(within(place).getByRole("option", { name: "Pick a player" })).toBeInTheDocument();
    await expect(canvas.getByText(/so the Division stays 4/)).toBeVisible();
  },
};

/** A waiting Team ticked: it joins the bottom of the bottom Division. */
export const TeamJoining: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Dev Shah" }));
    await expect(canvas.getByRole("group", { name: "Teams waiting for a place" })).toHaveTextContent(
      "Ticked Teams start Stage 2 at the bottom of Division 2.",
    );
  },
};

/** The League's last Stage: closing ends the League, nobody moves, and there are no dates to set. */
export const LastStage: Story = {
  args: { nextStage: null, waiting: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("note")).toHaveTextContent("Closing it ends the League, and nobody moves.");
    await expect(canvas.queryByLabelText("Starts")).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and end the League" })).toBeEnabled();
  },
};

/** Foursomes with nobody waiting (#279 review): it says so, and the close waits until a Player is added. */
export const FoursomesNobodyWaiting: Story = {
  args: { ...TeamWithdrawn.args, foursomes: true, waiting: [], replaceable: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nobody is waiting for a place")).toBeVisible();
    await expect(canvas.getByText(/Add a player to the league on its page first/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" })).toBeDisabled();
  },
};

/** A Division of 2 where one Team withdraws (#279 review): nobody instead would leave one Team, so it says so and waits. */
export const DivisionTooSmall: Story = {
  args: {
    divisions: [{ number: 1, teams: [team("a", "Ann Cole", 1, "1–0, +4"), team("b", "Bob Hart", 2, "0–1, -4", true)], ties: [] }],
    waiting: [],
    replaceable: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Division 1 would have one Team")).toBeVisible();
    await expect(canvas.getByText(/Nobody is waiting for a place: add a Team to the league/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" })).toBeDisabled();
  },
};

/** The same Division with a Team waiting: naming it fixes the size, and the close can go ahead. */
export const DivisionTooSmallUntilReplaced: Story = {
  args: { ...DivisionTooSmall.args, waiting: [{ teamId: "e", name: "Dev Shah" }], replaceable: [{ teamId: "e", name: "Dev Shah" }] },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(/A Division needs at least 2: name a Team waiting for a place/)).toBeVisible();
    await userEvent.selectOptions(canvas.getByLabelText("Bob Hart's place"), "Dev Shah");
    await expect(canvas.queryByText("Division 1 would have one Team")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" })).toBeEnabled();
  },
};

/** Ann, top of Division 1, withdraws, and the only Team waiting is ticked to join Division 2 (#279 review): untick it. */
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
    await expect(canvas.getByText(/untick a joining Team, or change a pick, to name it here/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" })).toBeDisabled();
  },
};

/*
 * The real `closeStage` (#288, ADR-0042), through each way its write can go, with the API's reply scripted. Its Teams
 * have ids the API could have issued, or the action wouldn't send the close. A redirect mounts the form again as it
 * was, and the page it lands on isn't here, so only the refusal the form itself shows takes a snapshot.
 */
const LEAGUE = "00000000-0000-4000-8000-000000000001";
const teamId = (n: number) => `00000000-0000-4000-8000-0000000000${n}`;
const SENT = {
  divisions: [
    { number: 1, teams: [team(teamId(11), "Josh Lee", 1, "1–0, +4"), team(teamId(12), "Ravi Rao", 2, "0–1, -4")], ties: [] },
    { number: 2, teams: [team(teamId(21), "Omar Ali", 1, "1–0, +2"), team(teamId(22), "Tom Reid", 2, "0–1, -2")], ties: [] },
  ],
  waiting: [],
  replaceable: [],
};
const CLOSE = "POST /leagues/{leagueId}/close";
const noSnapshot = { chromatic: { disableSnapshot: true } };

const closeIt = (canvas: Canvas, userEvent: Parameters<NonNullable<Story["play"]>>[0]["userEvent"]) =>
  userEvent.click(canvas.getByRole("button", { name: "Close Stage 1 and open Stage 2" }));

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** It closed: the whole app refreshes, then the League's page says so. */
export const Closed: Story = {
  args: SENT,
  parameters: noSnapshot,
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

/** The API refused the dates: its words sit by the field they name, what was typed stays, and nothing refreshes. */
export const DatesRefused: Story = {
  args: { ...SENT, nextStage: { startDate: "2026-11-30", endDate: "2026-12-31" } },
  beforeEach: () =>
    scriptApi({
      [CLOSE]: { status: 400, body: { errors: { nextStartDate: ["The next Stage starts after this one ends: on 1 Dec 2026 or later."] } } },
    }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    await waitFor(() =>
      expect(canvas.getByLabelText("Starts")).toHaveAccessibleDescription(
        /The next Stage starts after this one ends: on 1 Dec 2026 or later\./,
      ),
    );
    await expect(canvas.getByLabelText("Starts")).toHaveValue("2026-11-30");
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** A Score or a waiting Team changed since the screen loaded: back to it, keeping the dates, saying so. Nothing refreshes. */
export const ThingsChanged: Story = {
  args: SENT,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "standings-changed" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?start=2026-12-01&end=2026-12-31&notice=close.standings-changed`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words.title).toBe("The Stage didn't close");
  },
};

/** A Game has no Score after all: back to the screen, saying so, without the dates. */
export const GameUnscored: Story = {
  args: SENT,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "stage-queue-not-empty" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?notice=close.stage-queue-not-empty`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words).toEqual({
      title: "A game still has no score",
      description: "Settle it below, then close the Stage.",
    });
  },
};

/**
 * The Teams waiting for a place changed since the screen loaded: back to it, keeping the dates, as for a changed Score.
 * Each type a rule names has a story, so one dropped from its list falls through to the lost race and fails here.
 */
export const LeagueChanged: Story = {
  args: SENT,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "league-changed" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?start=2026-12-01&end=2026-12-31&notice=close.league-changed`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words.title).toBe("The Stage didn't close");
  },
};

/** A doubles Team's partner leaves at this close (#21 part 4): back to the screen, without the dates, saying what to do. */
export const PartnerLeaving: Story = {
  args: SENT,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "partner-leaving" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    const landed = `/manage/leagues/${LEAGUE}/close?notice=close.partner-leaving`;
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(closeNotices.read(queryOf(landed))?.words).toEqual({
      title: "The Stage didn't close",
      description: "A team's partner leaves at this close. Name the new partner below, or take it back.",
    });
  },
};

/** Someone got there first (another 409: the League has ended): the League's page, refreshed, without "closed". */
export const ClosedAlready: Story = {
  args: SENT,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 409, body: { type: "stage-closed" } } }),
  play: async ({ canvas, userEvent }) => {
    await closeIt(canvas, userEvent);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}`));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Anything else is the error page's: the error names the call. Called here as the form would, since it throws. */
export const CloseFails: Story = {
  args: SENT,
  parameters: noSnapshot,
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
