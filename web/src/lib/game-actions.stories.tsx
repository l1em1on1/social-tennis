import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactElement, ReactNode } from "react";
import { expect, mocked, waitFor } from "storybook/test";
import { GameNotice } from "@/app/(app)/games/[gameId]/notices";
import { scoreFormNotices, scoreFormWords } from "@/words/score-entry";
import { availabilityNotices } from "@/app/(app)/leagues/[leagueId]/availability/notices";
import { usualWeekWords, weekNotices } from "@/words/profiles";
import { AvailabilityForm } from "@/components/availability-form";
import { DefaultTimesForm } from "@/components/default-times-form";
import { GameArrangement } from "@/components/game-arrangement";
import { ScoreConfirmation } from "@/components/score-confirmation";
import { ScoreEntryForm, type ScoreEntryMode } from "@/components/score-entry-form";
import { SubstitutesCard } from "@/components/substitutes-card";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { queryOf } from "@/lib/__mocks__/landed";
import { nameSubstitute, unvoidGame, voidGame } from "@/lib/actions/games";
import { apiCall, scriptApi, type ApiScript, type Reply } from "@/lib/api/__mocks__/scripted";
import type { SetEntry } from "@/lib/score";
import type { Query } from "@/lib/writes/core";

/**
 * The Game actions (ADR-0042) that land on the Match screen, and the days and
 * times a Player is free. How the forms look is in their own stories.
 */
const meta = {
  title: "Writes/Game actions",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

const GAME = "00000000-0000-4000-8000-000000000009";
const LEAGUE = "00000000-0000-4000-8000-000000000002";
const ANN = "00000000-0000-4000-8000-0000000000a1";
const SAM = "00000000-0000-4000-8000-0000000000b1";

const ANN_SIGNED_IN: ApiScript = {
  "GET /auth/me": {
    status: 200,
    body: {
      userId: "u1",
      email: "ann@example.test",
      admin: false,
      manages: false,
      managesClub: false,
      managesSocials: false,
      managesCoaching: false,
    },
  },
  "GET /players": { status: 200, body: { players: [{ id: ANN, name: "Ann Lee", gender: null, clubs: [] }] } },
};

/**
 * Storybook's redirect boundary pushes the action's `redirect` to the router,
 * then mounts the story again, which reads that query.
 */
function Landed({ shows }: { shows: (query: Query) => ReactNode }): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      {shows(queryOf(landed))}
    </div>
  ) : null;
}

const matchScreen = (query: Query): ReactNode => <GameNotice query={query} stage="Stage 1" />;

const onPage = (form: ReactNode, shows: (query: Query) => ReactNode = matchScreen): ReactElement => (
  <div className="flex flex-col gap-4">
    <Landed shows={shows} />
    {form}
  </div>
);

interface RoundTrip {
  form: ReactNode;
  fill?: (play: Play) => Promise<void>;
  press: string;
  script?: ApiScript;
  shows?: (query: Query) => ReactNode;
  landed: string;
  says: string;
}

const roundTrip = ({ form, fill, press, script, shows, landed, says }: RoundTrip, refreshes: boolean): Story => ({
  render: () => onPage(form, shows),
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, ...script }),
  play: async (play) => {
    const { canvas, userEvent } = play;
    await fill?.(play);
    await userEvent.click(canvas.getByRole("button", { name: press }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(landed);
    if (refreshes) await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    else await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

const wentThrough = (trip: RoundTrip): Story => roundTrip(trip, true);

const refused = (trip: RoundTrip): Story => roundTrip(trip, false);

const sends = (story: Story, ...call: Parameters<typeof apiCall>): Story => ({
  ...story,
  play: async (play) => {
    await story.play?.(play);
    await expect(apiCall).toHaveBeenCalledWith(...call);
  },
});

const set = (first: number, second: number): SetEntry => ({ first, second, firstPoints: 0, secondPoints: 0 });

const scoreForm = (mode: ScoreEntryMode): ReactNode => (
  <ScoreEntryForm
    gameId={GAME}
    mode={mode}
    playerId={mode === "enter" || mode === "correct" || mode === "query" ? ANN : undefined}
    version={mode === "correct" || mode === "override" || mode === "query" ? 7 : undefined}
    sides={["Ann Lee", "Bob Ray"]}
    format={{ gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false }}
    stageStart="2026-11-01"
    today="2026-11-22"
    initial={{ sets: [set(5, 4)] }}
  />
);

const sixFour = async ({ canvas, userEvent }: Play): Promise<void> => {
  await userEvent.click(canvas.getAllByRole("button", { name: "One more" })[0]);
};

const entry = {
  playedOn: "2026-11-22",
  sets: [{ first: 6, second: 4, firstTiebreak: null, secondTiebreak: null }],
  retirementWinner: null,
};

const score = (
  mode: ScoreEntryMode,
  press: string,
  reply: Reply = { status: 204 },
): Pick<RoundTrip, "form" | "fill" | "press" | "script"> => ({
  form: scoreForm(mode),
  fill: sixFour,
  press,
  script: {
    "POST /games/{gameId}/players/{playerId}/score": reply,
    "PUT /games/{gameId}/players/{playerId}/score": reply,
    "PUT /games/{gameId}/players/{playerId}/score/query": reply,
    "PUT /games/{gameId}/score/override": reply,
    "POST /games/{gameId}/score/record": reply,
  },
});

export const ScoreEntered = sends(
  wentThrough({
    ...score("enter", scoreFormWords.save.enter),
    landed: `/games/${GAME}?notice=score.enter`,
    says: "Got it! The score's in, and everyone in the league can see it.",
  }),
  "POST",
  "/games/{gameId}/players/{playerId}/score",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: entry },
);

export const ScoreCorrected = sends(
  wentThrough({
    ...score("correct", scoreFormWords.save.correct),
    landed: `/games/${GAME}?notice=score.correct`,
    says: "Got it! The score's corrected, and its history keeps every change.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { ...entry, version: 7 } },
);

export const ScoreOverridden = sends(
  wentThrough({
    ...score("override", scoreFormWords.save.override),
    landed: `/games/${GAME}?notice=score.override`,
    says: "Got it! Your override's in, and the score's history keeps every change.",
  }),
  "PUT",
  "/games/{gameId}/score/override",
  { params: { path: { gameId: GAME } }, body: { ...entry, version: 7 } },
);

export const ScoreRecorded = sends(
  wentThrough({
    ...score("record", scoreFormWords.save.record),
    landed: `/games/${GAME}?notice=score.record`,
    says: "Got it! The score's in. The players in the game can still correct it while the Stage is open.",
  }),
  "POST",
  "/games/{gameId}/score/record",
  { params: { path: { gameId: GAME } }, body: entry },
);

export const ScoreQueried = sends(
  wentThrough({
    ...score("query", scoreFormWords.save.query),
    landed: `/games/${GAME}?notice=score.query`,
    says: "Got it! The other side can see your score now, and accept it.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score/query",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { ...entry, note: null, version: 7 } },
);

const confirmation = (turn: "Answer" | "Decide"): ReactNode => (
  <ScoreConfirmation
    gameId={GAME}
    turn={turn}
    playerId={ANN}
    sides={["Ann Lee", "Bob Ray"]}
    timeZone="Europe/London"
    confirmation={{
      status: turn === "Answer" ? "Waiting" : "Queried",
      askedSide: turn === "Answer" ? 1 : 2,
      answerBy: "2026-11-25T18:30:00Z",
      answeredBy: turn === "Answer" ? null : "Bob Ray",
      proposed: null,
      note: null,
      turns: [],
      version: 4,
    }}
  />
);

const CONFIRMED = "PUT /games/{gameId}/players/{playerId}/score/confirmed";

export const ScoreConfirmed = sends(
  wentThrough({
    form: confirmation("Answer"),
    press: "Yes, confirm it",
    script: { [CONFIRMED]: { status: 204 } },
    landed: `/games/${GAME}?notice=score.confirm`,
    says: "Thanks! The score's confirmed.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score/confirmed",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { version: 4 } },
);

export const ScoreAccepted = sends(
  wentThrough({
    form: confirmation("Decide"),
    press: "Accept their score",
    script: { "PUT /games/{gameId}/players/{playerId}/score/query/accepted": { status: 204 } },
    landed: `/games/${GAME}?notice=score.accept`,
    says: "Thanks! The score's changed to theirs, and that settles it.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score/query/accepted",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { version: 4 } },
);

export const NothingLeftToConfirm = refused({
  form: confirmation("Answer"),
  press: "Yes, confirm it",
  script: { [CONFIRMED]: { status: 409, body: { type: "nothing-to-answer" } } },
  landed: `/games/${GAME}?notice=score.nothing-to-answer`,
  says: "There's nothing left to answer",
});

export const ScoreNotTaken: Story = {
  render: () => onPage(scoreForm("enter")),
  beforeEach: () =>
    scriptApi({
      "POST /games/{gameId}/players/{playerId}/score": { status: 400, body: { errors: { "sets[0]": ["The API says no to this set."] } } },
    }),
  play: async (play) => {
    const { canvas, userEvent } = play;
    await sixFour(play);
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.enter }));
    await expect(await canvas.findByText("The API says no to this set.")).toBeVisible();
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–4");
    await expect(redirect).not.toHaveBeenCalled();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** React resets an uncontrolled field when the form's action finishes, which would lose the note. */
export const QueryNotTaken: Story = {
  render: () => onPage(scoreForm("query")),
  beforeEach: () =>
    scriptApi({
      "PUT /games/{gameId}/players/{playerId}/score/query": {
        status: 400,
        body: { errors: { "sets[0]": ["The API says no to this set."] } },
      },
    }),
  play: async (play) => {
    const { canvas, userEvent } = play;
    await sixFour(play);
    await userEvent.type(canvas.getByLabelText(scoreFormWords.note), "We counted it twice");
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.query }));
    await expect(await canvas.findByText("The API says no to this set.")).toBeVisible();
    await expect(canvas.getByLabelText(scoreFormWords.note)).toHaveValue("We counted it twice");
  },
};

export const ScoreChangedMeanwhile = refused({
  ...score("correct", scoreFormWords.save.correct, { status: 409, body: { type: "score-changed" } }),
  shows: (query) => scoreFormNotices.read(query)?.words,
  landed: `/games/${GAME}/score?notice=score-form.score-changed`,
  says: `${scoreFormWords.changed.what} ${scoreFormWords.changed.next}`,
});

/** Someone entered it first: the Match screen shows theirs. */
export const ScoredMeanwhile = refused({
  ...score("enter", scoreFormWords.save.enter, { status: 409, body: { type: "already-scored" } }),
  landed: `/games/${GAME}?notice=score.already-scored`,
  says: "That didn't saveSomeone got there first: here's the score they entered.",
});

export const StageClosedMeanwhile = refused({
  ...score("correct", scoreFormWords.save.correct, { status: 409, body: { type: "stage-closed" } }),
  landed: `/games/${GAME}?notice=score.stage-closed`,
  says: "That didn't saveStage 1 has closed, so its players can't change this game's score any more.",
});

/** A sub was named for Ann since the form opened, so they enter the Score. */
export const NotTheirsToScore = refused({
  ...score("enter", scoreFormWords.save.enter, { status: 403, body: { type: "not-in-game" } }),
  landed: `/games/${GAME}?notice=score.not-in-game`,
  says: "That didn't saveOnly the players in this game can enter its score.",
});

export const GameGone: Story = {
  render: () => onPage(scoreForm("enter")),
  beforeEach: () => scriptApi({ "POST /games/{gameId}/players/{playerId}/score": { status: 404 } }),
  play: async (play) => {
    const { canvas, userEvent } = play;
    await sixFour(play);
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.enter }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/games/${GAME}`));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

const notPlayed = (reply: Reply): Pick<RoundTrip, "form" | "press" | "script"> => ({
  form: (
    <form action={voidGame}>
      <input type="hidden" name="gameId" value={GAME} />
      <SubmitButton variant="secondary" pendingLabel="Marking…">
        Mark not played (manager)
      </SubmitButton>
    </form>
  ),
  press: "Mark not played (manager)",
  script: { "PUT /games/{gameId}/not-played": reply },
});

const undoNotPlayed = (reply: Reply): Pick<RoundTrip, "form" | "press" | "script"> => ({
  form: (
    <form action={unvoidGame}>
      <input type="hidden" name="gameId" value={GAME} />
      <SubmitButton variant="secondary" pendingLabel="Undoing…">
        Undo: it can still be played
      </SubmitButton>
    </form>
  ),
  press: "Undo: it can still be played",
  script: { "DELETE /games/{gameId}/not-played": reply },
});

export const MarkedNotPlayed = wentThrough({
  ...notPlayed({ status: 204 }),
  landed: `/games/${GAME}?notice=score.void`,
  says: "Done! It's marked not played, so it doesn't count for either side.",
});

export const BackOn = wentThrough({
  ...undoNotPlayed({ status: 204 }),
  landed: `/games/${GAME}?notice=score.unvoid`,
  says: "Done! It's back on, so it can be played and scored.",
});

export const NotPlayedButScored = refused({
  ...notPlayed({ status: 409, body: { type: "already-scored" } }),
  landed: `/games/${GAME}?notice=score.already-scored`,
  says: "That didn't saveSomeone got there first: here's the score they entered.",
});

export const BackOnTooLate = refused({
  ...undoNotPlayed({ status: 409, body: { type: "stage-closed" } }),
  landed: `/games/${GAME}?notice=score.stage-closed`,
  says: "That didn't saveStage 1 has closed, so its players can't change this game's score any more.",
});

const DATE = "PUT /games/{gameId}/players/{playerId}/date";

const arrangement = (reply: Reply): Pick<RoundTrip, "form" | "press" | "script"> => ({
  form: (
    <GameArrangement
      gameId={GAME}
      leagueId={LEAGUE}
      playerId={ANN}
      availability={{ shared: [{ date: "2026-11-24", from: "18:30:00", to: "22:00:00" }], notGiven: [] }}
      stageStart="2026-11-01"
    />
  ),
  press: "Save",
  script: { [DATE]: reply },
});

export const Arranged = sends(
  wentThrough({
    ...arrangement({ status: 204 }),
    landed: `/games/${GAME}?notice=arrange.arranged`,
    says: "All set! Everyone in the game can see when it's on.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/date",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { date: "2026-11-24", startTime: "18:30", court: null } },
);

export const DateCleared = sends(
  wentThrough({
    ...arrangement({ status: 204 }),
    fill: async ({ canvas, userEvent }) => userEvent.clear(canvas.getByLabelText("Agreed date")),
    landed: `/games/${GAME}?notice=arrange.unarranged`,
    says: "Done! There's no agreed date now. Any of you can set one.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/date",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { date: null, startTime: null, court: null } },
);

export const DateWithoutATime = refused({
  ...arrangement({ status: 204 }),
  fill: async ({ canvas, userEvent }) => userEvent.clear(canvas.getByLabelText("Start time")),
  landed: `/games/${GAME}?notice=arrange.time`,
  says: "That didn't saveAdd a start time to go with the date.",
});

export const DateNotTaken = refused({
  ...arrangement({ status: 400, body: { errors: { date: ["Pick a day in the Stage."] } } }),
  landed: `/games/${GAME}?notice=arrange.invalid`,
  says: "That didn't savePick a day from the Stage's start to the league's end, and check the court note isn't too long.",
});

/** Its words are about arranging, not the Score's. */
export const ArrangedButScored = refused({
  ...arrangement({ status: 409, body: { type: "already-scored" } }),
  landed: `/games/${GAME}?notice=arrange.already-scored`,
  says: "That didn't saveThis game has a score now, so it's been played.",
});

export const ArrangedButWithdrawn = refused({
  ...arrangement({ status: 409, body: { type: "side-withdrawn" } }),
  landed: `/games/${GAME}?notice=arrange.side-withdrawn`,
  says: "That didn't saveSomeone in this game has left the league, so it won't be played.",
});

const SUB = "PUT /games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}";

const openSubs = async ({ canvas, userEvent }: Play): Promise<void> => userEvent.click(canvas.getByRole("button", { name: "Pick a sub" }));

const subs = (reply: Reply, named = false, as: string | null = ANN): Pick<RoundTrip, "form" | "fill" | "press" | "script"> => ({
  form: (
    <SubstitutesCard
      gameId={GAME}
      playerId={as}
      named={named ? [{ replacedPlayerId: ANN, replaced: "Ann Lee", substitute: "Sam Lee", canRemove: true }] : []}
      replaceable={[{ playerId: ANN, name: "Ann Lee" }]}
      candidates={[{ playerId: SAM, name: "Sam Lee" }]}
    />
  ),
  fill: async (play: Play) => {
    await openSubs(play);
    await play.userEvent.type(play.canvas.getByRole("combobox", { name: "Who's playing for you?" }), "Sam Lee");
  },
  press: "Save the sub",
  script: {
    [SUB]: reply,
    "DELETE /games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}": reply,
    "DELETE /games/{gameId}/substitutes/{replacedPlayerId}": reply,
  },
});

export const SubNamed = sends(
  wentThrough({
    ...subs({ status: 204 }),
    landed: `/games/${GAME}?notice=sub.named`,
    says: "All set! The sub plays this game now: they arrange it and enter its score.",
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}",
  { params: { path: { gameId: GAME, playerId: ANN, replacedPlayerId: ANN } }, body: { substituteId: SAM } },
);

export const SubTakenOut = sends(
  wentThrough({
    ...subs({ status: 204 }, true),
    fill: undefined,
    press: "Take out Sam Lee, sub for Ann Lee",
    landed: `/games/${GAME}?notice=sub.removed`,
    says: "Done! The sub's out, and the regular player is back in for this game.",
  }),
  "DELETE",
  "/games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}",
  { params: { path: { gameId: GAME, playerId: ANN, replacedPlayerId: ANN } } },
);

export const SubTakenOutByManager = sends(
  wentThrough({
    ...subs({ status: 204 }, true, null),
    fill: undefined,
    press: "Take out Sam Lee, sub for Ann Lee",
    landed: `/games/${GAME}?notice=sub.removed`,
    says: "Done! The sub's out, and the regular player is back in for this game.",
  }),
  "DELETE",
  "/games/{gameId}/substitutes/{replacedPlayerId}",
  { params: { path: { gameId: GAME, replacedPlayerId: ANN } } },
);

export const NobodyPicked = refused({
  ...subs({ status: 204 }),
  fill: openSubs,
  landed: `/games/${GAME}?notice=sub.pick`,
  says: "That didn't savePick who's playing from the list, then save again.",
});

/** A manager didn't say whose place it is (the browser asks first, so called as a form changed by hand would). */
export const NobodyToReplace: Story = {
  render: () => onPage(subs({ status: 204 }).form),
  beforeEach: () => scriptApi(ANN_SIGNED_IN),
  play: async () => {
    const form = new FormData();
    form.set("gameId", GAME);
    form.set("substituteId", SAM);
    await expect(nameSubstitute(form)).rejects.toThrow();
    await expect(redirect).toHaveBeenCalledWith(`/games/${GAME}?notice=sub.who`);
    await expect(apiCall).not.toHaveBeenCalledWith("PUT", expect.anything(), expect.anything());
  },
};

export const SubNotAMember = refused({
  ...subs({ status: 400, body: { errors: { substituteId: ["Not a member."] } } }),
  landed: `/games/${GAME}?notice=sub.not-member`,
  says: "That didn't saveThey're not a member of the club any more. Pick someone else.",
});

export const SubsOff = refused({
  ...subs({ status: 409, body: { type: "substitutes-off" } }),
  landed: `/games/${GAME}?notice=sub.substitutes-off`,
  says: "That didn't saveThe league's manager has turned subs off.",
});

export const NotOnThatSide = refused({
  ...subs({ status: 403, body: { type: "not-on-side" } }, true),
  fill: undefined,
  press: "Take out Sam Lee, sub for Ann Lee",
  landed: `/games/${GAME}?notice=sub.not-on-side`,
  says: "That didn't saveOnly a player on that side, or the league's manager, can pick their sub.",
});

const usualWeek = [{ weekday: "Tuesday" as const, from: "18:00:00", to: "22:00:00" }];

const availability = (reply: Reply, to = "14:00:00"): Pick<RoundTrip, "form" | "press" | "script" | "shows"> => ({
  form: (
    <AvailabilityForm
      leagueId={LEAGUE}
      playerId={ANN}
      firstDay="2026-11-01"
      lastDay="2026-11-30"
      today="2026-11-20"
      defaults={usualWeek}
      days={[{ date: "2026-11-24", times: "Window", from: "12:00:00", to }]}
    />
  ),
  press: "Save my days",
  script: { "PUT /leagues/{leagueId}/players/{playerId}/availability": reply },
  shows: (query) => {
    const notice = availabilityNotices.read(query);
    return notice?.kind === "refused" ? <ErrorState {...notice.words} /> : notice?.words;
  },
});

export const DaysSaved = sends(
  wentThrough({
    ...availability({ status: 204 }),
    landed: `/leagues/${LEAGUE}/availability?notice=availability.saved`,
    says: "Got it! Your games now show the days that work for everyone.",
  }),
  "PUT",
  "/leagues/{leagueId}/players/{playerId}/availability",
  {
    params: { path: { leagueId: LEAGUE, playerId: ANN } },
    body: { days: [{ date: "2026-11-24", times: "Window", from: "12:00", to: "14:00" }] },
  },
);

export const DayEndsBeforeItStarts = refused({
  ...availability({ status: 204 }, "10:00:00"),
  landed: `/leagues/${LEAGUE}/availability?notice=availability.invalid`,
  says: "That didn't saveOne of your times is missing or ends before it starts. Fix it and try again.",
});

export const DaysMoved = refused({
  ...availability({ status: 409, body: { type: "stage-closed" } }),
  landed: `/leagues/${LEAGUE}/availability?notice=availability.changed`,
  says: "That didn't saveThings moved while you were picking. Have a look and save again.",
});

const week = (reply: Reply, to = "22:00:00"): Pick<RoundTrip, "form" | "press" | "script" | "shows"> => ({
  form: <DefaultTimesForm playerId={ANN} leagueId={LEAGUE} defaults={[{ ...usualWeek[0], to }]} />,
  press: usualWeekWords.submit,
  script: { "PUT /players/{playerId}/default-times": reply },
  shows: (query) => {
    const notice = weekNotices.read(query);
    return notice?.kind === "refused" ? <ErrorState {...notice.words} /> : notice?.words;
  },
});

export const WeekSaved = sends(
  wentThrough({
    ...week({ status: 204 }),
    landed: `/profiles/${ANN}/default-times?league=${LEAGUE}&notice=week.saved`,
    says: weekNotices.words.done.saved,
  }),
  "PUT",
  "/players/{playerId}/default-times",
  { params: { path: { playerId: ANN } }, body: { days: [{ weekday: "Tuesday", from: "18:00", to: "22:00" }] } },
);

export const WeekEndsBeforeItStarts = refused({
  ...week({ status: 204 }, "17:00:00"),
  landed: `/profiles/${ANN}/default-times?league=${LEAGUE}&notice=week.invalid`,
  says: `${weekNotices.words.refused.invalid.title}${weekNotices.words.refused.invalid.description}`,
});
