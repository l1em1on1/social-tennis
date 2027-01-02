import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactElement, ReactNode } from "react";
import { expect, fn, mocked, waitFor, within } from "storybook/test";
import { GameNotice } from "@/app/(app)/games/[gameId]/game-notice";
import { scoreFormNotices, scoreFormWords } from "@/words/score-entry";
import { availabilityNotices, availabilityWords } from "@/words/availability";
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
import { saveAvailability } from "@/lib/actions/availability";
import { nameSubstitute, unvoidGame, voidGame } from "@/lib/actions/games";
import { saveDefaultTimes } from "@/lib/actions/players";
import { apiCall, scriptApi, type ApiScript, type Reply } from "@/lib/api/__mocks__/scripted";
import type { SetEntry } from "@/lib/score";
import type { Query } from "@/lib/writes/core";
import { didntSave } from "@/words/writes";
import { arrangeWords, arrangementNotices, confirmScoreWords, resultWords, scoreNotices, subNotices, subWords } from "@/words/game";
import { stepperWords } from "@/words/controls";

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

const notSaved = (description: string): string => {
  const words = didntSave(description);
  return `${words.title}${words.description}`;
};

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
  await userEvent.click(canvas.getAllByRole("button", { name: stepperWords.more })[0]);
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
    says: scoreNotices.words.done.enter,
  }),
  "POST",
  "/games/{gameId}/players/{playerId}/score",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: entry },
);

export const ScoreCorrected = sends(
  wentThrough({
    ...score("correct", scoreFormWords.save.correct),
    landed: `/games/${GAME}?notice=score.correct`,
    says: scoreNotices.words.done.correct,
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { ...entry, version: 7 } },
);

export const ScoreOverridden = sends(
  wentThrough({
    ...score("override", scoreFormWords.save.override),
    landed: `/games/${GAME}?notice=score.override`,
    says: scoreNotices.words.done.override,
  }),
  "PUT",
  "/games/{gameId}/score/override",
  { params: { path: { gameId: GAME } }, body: { ...entry, version: 7 } },
);

export const ScoreRecorded = sends(
  wentThrough({
    ...score("record", scoreFormWords.save.record),
    landed: `/games/${GAME}?notice=score.record`,
    says: scoreNotices.words.done.record,
  }),
  "POST",
  "/games/{gameId}/score/record",
  { params: { path: { gameId: GAME } }, body: entry },
);

export const ScoreQueried = sends(
  wentThrough({
    ...score("query", scoreFormWords.save.query),
    landed: `/games/${GAME}?notice=score.query`,
    says: scoreNotices.words.done.query,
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
    press: confirmScoreWords.asked.confirm,
    script: { [CONFIRMED]: { status: 204 } },
    landed: `/games/${GAME}?notice=score.confirm`,
    says: scoreNotices.words.done.confirm,
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score/confirmed",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { version: 4 } },
);

export const ScoreAccepted = sends(
  wentThrough({
    form: confirmation("Decide"),
    press: confirmScoreWords.queried.accept,
    script: { "PUT /games/{gameId}/players/{playerId}/score/query/accepted": { status: 204 } },
    landed: `/games/${GAME}?notice=score.accept`,
    says: scoreNotices.words.done.accept,
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/score/query/accepted",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { version: 4 } },
);

export const NothingLeftToConfirm = refused({
  form: confirmation("Answer"),
  press: confirmScoreWords.asked.confirm,
  script: { [CONFIRMED]: { status: 409, body: { type: "nothing-to-answer" } } },
  landed: `/games/${GAME}?notice=score.nothing-to-answer`,
  says: scoreNotices.words.refused["nothing-to-answer"],
});

/** The web words the code, and leaves the API's own message alone. */
const setRefused = {
  errors: { "sets[0]": ["The API's message, for a developer."] },
  codes: { "sets[0]": [{ code: "set-too-long", limit: 6 }] },
};

export const ScoreNotTaken: Story = {
  render: () => onPage(scoreForm("enter")),
  beforeEach: () =>
    scriptApi({
      "POST /games/{gameId}/players/{playerId}/score": { status: 400, body: setRefused },
    }),
  play: async (play) => {
    const { canvas, userEvent } = play;
    await sixFour(play);
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.enter }));
    await expect(await canvas.findByText("A set ends at 6 games.")).toBeVisible();
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–4");
    await expect(redirect).not.toHaveBeenCalled();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const RetirementNotTaken: Story = {
  ...ScoreNotTaken,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await userEvent.click(canvas.getByRole("radio", { name: "Ann Lee" }));
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.enter }));
    await expect(await canvas.findByText("A set ends at 6 games.")).toBeVisible();
    await expect(canvas.getByRole("switch")).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Ann Lee" })).toBeChecked();
  },
};

/** React resets an uncontrolled field when the form's action finishes, which would lose the note. */
export const QueryNotTaken: Story = {
  render: () => onPage(scoreForm("query")),
  beforeEach: () =>
    scriptApi({
      "PUT /games/{gameId}/players/{playerId}/score/query": {
        status: 400,
        body: setRefused,
      },
    }),
  play: async (play) => {
    const { canvas, userEvent } = play;
    await sixFour(play);
    await userEvent.type(canvas.getByLabelText(scoreFormWords.note), "We counted it twice");
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.query }));
    await expect(await canvas.findByText("A set ends at 6 games.")).toBeVisible();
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
  says: notSaved(scoreNotices.words.refused["already-scored"]),
});

export const StageClosedMeanwhile = refused({
  ...score("correct", scoreFormWords.save.correct, { status: 409, body: { type: "stage-closed" } }),
  landed: `/games/${GAME}?notice=score.stage-closed`,
  says: notSaved(scoreNotices.words.refused["stage-closed"]("Stage 1")),
});

/** A sub was named for Ann since the form opened, so they enter the Score. */
export const NotTheirsToScore = refused({
  ...score("enter", scoreFormWords.save.enter, { status: 403, body: { type: "not-in-game" } }),
  landed: `/games/${GAME}?notice=score.not-in-game`,
  says: notSaved(scoreNotices.words.refused["not-in-game"]),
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
      <SubmitButton variant="secondary" pendingLabel={resultWords.none.marking}>
        {resultWords.none.markNotPlayed}
      </SubmitButton>
    </form>
  ),
  press: resultWords.none.markNotPlayed,
  script: { "PUT /games/{gameId}/not-played": reply },
});

const undoNotPlayed = (reply: Reply): Pick<RoundTrip, "form" | "press" | "script"> => ({
  form: (
    <form action={unvoidGame}>
      <input type="hidden" name="gameId" value={GAME} />
      <SubmitButton variant="secondary" pendingLabel={resultWords.notPlayed.undoing}>
        {resultWords.notPlayed.undo}
      </SubmitButton>
    </form>
  ),
  press: resultWords.notPlayed.undo,
  script: { "DELETE /games/{gameId}/not-played": reply },
});

export const MarkedNotPlayed = wentThrough({
  ...notPlayed({ status: 204 }),
  landed: `/games/${GAME}?notice=score.void`,
  says: scoreNotices.words.done.void,
});

export const BackOn = wentThrough({
  ...undoNotPlayed({ status: 204 }),
  landed: `/games/${GAME}?notice=score.unvoid`,
  says: scoreNotices.words.done.unvoid,
});

export const NotPlayedButScored = refused({
  ...notPlayed({ status: 409, body: { type: "already-scored" } }),
  landed: `/games/${GAME}?notice=score.already-scored`,
  says: notSaved(scoreNotices.words.refused["already-scored"]),
});

export const BackOnTooLate = refused({
  ...undoNotPlayed({ status: 409, body: { type: "stage-closed" } }),
  landed: `/games/${GAME}?notice=score.stage-closed`,
  says: notSaved(scoreNotices.words.refused["stage-closed"]("Stage 1")),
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
  press: arrangeWords.save,
  script: { [DATE]: reply },
});

export const Arranged = sends(
  wentThrough({
    ...arrangement({ status: 204 }),
    landed: `/games/${GAME}?notice=arrange.arranged`,
    says: arrangementNotices.words.done.arranged,
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/date",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { date: "2026-11-24", startTime: "18:30", court: null } },
);

export const DateCleared = sends(
  wentThrough({
    ...arrangement({ status: 204 }),
    fill: async ({ canvas, userEvent }) => userEvent.clear(canvas.getByLabelText(arrangeWords.date.label)),
    landed: `/games/${GAME}?notice=arrange.unarranged`,
    says: arrangementNotices.words.done.unarranged,
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/date",
  { params: { path: { gameId: GAME, playerId: ANN } }, body: { date: null, startTime: null, court: null } },
);

export const DateWithoutATime = refused({
  ...arrangement({ status: 204 }),
  fill: async ({ canvas, userEvent }) => userEvent.clear(canvas.getByLabelText(arrangeWords.start.label)),
  landed: `/games/${GAME}?notice=arrange.time`,
  says: notSaved(arrangementNotices.words.refused.time),
});

export const DateNotTaken = refused({
  ...arrangement({ status: 400, body: { errors: { date: ["Pick a day in the Stage."] } } }),
  landed: `/games/${GAME}?notice=arrange.invalid`,
  says: notSaved(arrangementNotices.words.refused.invalid),
});

/** Its words are about arranging, not the Score's. */
export const ArrangedButScored = refused({
  ...arrangement({ status: 409, body: { type: "already-scored" } }),
  landed: `/games/${GAME}?notice=arrange.already-scored`,
  says: notSaved(arrangementNotices.words.refused["already-scored"]),
});

export const ArrangedButWithdrawn = refused({
  ...arrangement({ status: 409, body: { type: "side-withdrawn" } }),
  landed: `/games/${GAME}?notice=arrange.side-withdrawn`,
  says: notSaved(arrangementNotices.words.refused["side-withdrawn"]),
});

const SUB = "PUT /games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}";

const openSubs = async ({ canvas, userEvent }: Play): Promise<void> => userEvent.click(canvas.getByRole("button", { name: subWords.pick }));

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
    await play.userEvent.type(play.canvas.getByRole("combobox", { name: subWords.who.forYou }), "Sam Lee");
  },
  press: subWords.submit,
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
    says: subNotices.words.done.named,
  }),
  "PUT",
  "/games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}",
  { params: { path: { gameId: GAME, playerId: ANN, replacedPlayerId: ANN } }, body: { substituteId: SAM } },
);

export const SubTakenOut = sends(
  wentThrough({
    ...subs({ status: 204 }, true),
    fill: undefined,
    press: subWords.takeOut.label({ substitute: "Sam Lee", replaced: "Ann Lee" }),
    landed: `/games/${GAME}?notice=sub.removed`,
    says: subNotices.words.done.removed,
  }),
  "DELETE",
  "/games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}",
  { params: { path: { gameId: GAME, playerId: ANN, replacedPlayerId: ANN } } },
);

export const SubTakenOutByManager = sends(
  wentThrough({
    ...subs({ status: 204 }, true, null),
    fill: undefined,
    press: subWords.takeOut.label({ substitute: "Sam Lee", replaced: "Ann Lee" }),
    landed: `/games/${GAME}?notice=sub.removed`,
    says: subNotices.words.done.removed,
  }),
  "DELETE",
  "/games/{gameId}/substitutes/{replacedPlayerId}",
  { params: { path: { gameId: GAME, replacedPlayerId: ANN } } },
);

export const NobodyPicked = refused({
  ...subs({ status: 204 }),
  fill: openSubs,
  landed: `/games/${GAME}?notice=sub.pick`,
  says: notSaved(subNotices.words.refused.pick),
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
  says: notSaved(subNotices.words.refused["not-member"]),
});

export const SubsOff = refused({
  ...subs({ status: 409, body: { type: "substitutes-off" } }),
  landed: `/games/${GAME}?notice=sub.substitutes-off`,
  says: notSaved(subNotices.words.refused["substitutes-off"]),
});

export const NotOnThatSide = refused({
  ...subs({ status: 403, body: { type: "not-on-side" } }, true),
  fill: undefined,
  press: subWords.takeOut.label({ substitute: "Sam Lee", replaced: "Ann Lee" }),
  landed: `/games/${GAME}?notice=sub.not-on-side`,
  says: notSaved(subNotices.words.refused["not-on-side"]),
});

const usualWeek = [{ weekday: "Tuesday" as const, from: "18:00:00", to: "22:00:00" }];

const availability = (reply: Reply): Pick<RoundTrip, "form" | "press" | "script" | "shows"> => ({
  form: (
    <AvailabilityForm
      leagueId={LEAGUE}
      playerId={ANN}
      firstDay="2026-11-01"
      lastDay="2026-11-30"
      today="2026-11-20"
      defaults={usualWeek}
      days={[{ date: "2026-11-24", times: "Window", from: "12:00:00", to: "14:00:00" }]}
    />
  ),
  press: availabilityWords.save,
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
    says: availabilityNotices.words.done.saved,
  }),
  "PUT",
  "/leagues/{leagueId}/players/{playerId}/availability",
  {
    params: { path: { leagueId: LEAGUE, playerId: ANN } },
    body: { days: [{ date: "2026-11-24", times: "Window", from: "12:00", to: "14:00" }] },
  },
);

/** The forms stop these times first, so the actions are called as a form changed by hand would. */
const backwards = (form: ReactNode, action: (form: FormData) => Promise<void>, fields: Record<string, string>, landed: string): Story => ({
  render: () => onPage(form),
  beforeEach: () => scriptApi(ANN_SIGNED_IN),
  play: async () => {
    const sent = new FormData();
    for (const [name, value] of Object.entries({ playerId: ANN, leagueId: LEAGUE, ...fields })) sent.set(name, value);
    await expect(action(sent)).rejects.toThrow();
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalledWith("PUT", expect.anything(), expect.anything());
  },
});

export const DayEndsBeforeItStarts = backwards(
  availability({ status: 204 }).form,
  saveAvailability,
  { dates: "2026-11-24", "times-2026-11-24": "Window", "times-2026-11-24-from": "12:00", "times-2026-11-24-to": "10:00" },
  `/leagues/${LEAGUE}/availability?notice=availability.invalid`,
);

export const DaysMoved = refused({
  ...availability({ status: 409, body: { type: "stage-closed" } }),
  landed: `/leagues/${LEAGUE}/availability?notice=availability.changed`,
  says: `${availabilityNotices.words.refused.changed.title}${availabilityNotices.words.refused.changed.description}`,
});

const week = (reply: Reply): Pick<RoundTrip, "form" | "press" | "script" | "shows"> => ({
  form: <DefaultTimesForm playerId={ANN} leagueId={LEAGUE} defaults={usualWeek} />,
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

export const WeekEndsBeforeItStarts = backwards(
  week({ status: 204 }).form,
  saveDefaultTimes,
  { "default-Tuesday": "Window", "default-Tuesday-from": "18:00", "default-Tuesday-to": "17:00" },
  `/profiles/${ANN}/default-times?league=${LEAGUE}&notice=week.invalid`,
);

/**
 * React resets a form once its action finishes, whatever became of the save. Storybook mounts a story again on a
 * redirect, so here the action finishes without one: the Player isn't this login's any more.
 */
const keepsTyped = ({ form, press }: Pick<RoundTrip, "form" | "press">, day: string, unfold?: string): Story => ({
  render: () => onPage(form),
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, "GET /players": { status: 200, body: { players: [] } } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reset = fn();
    canvasElement.querySelector("form")?.addEventListener("reset", reset);
    if (unfold) await userEvent.click(canvas.getByRole("button", { name: unfold }));
    const to = canvas.getByLabelText(availabilityWords.toFor(day));
    await userEvent.clear(to);
    await userEvent.type(to, "20:30");
    await userEvent.click(canvas.getByRole("button", { name: press }));
    await waitFor(() => expect(reset).toHaveBeenCalled());
    await expect(to).toHaveValue("20:30");
    await expect(within(canvas.getByRole("group", { name: day })).getByRole("radio", { name: usualWeekWords.window })).toBeChecked();
  },
});

export const DaysKeptUnsaved = keepsTyped(
  availability({ status: 204 }),
  "Tuesday 24 November",
  availabilityWords.editDay("Tuesday 24 November"),
);

export const WeekKeptUnsaved = keepsTyped(week({ status: 204 }), "Tuesday");
