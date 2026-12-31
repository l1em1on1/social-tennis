import { ladderWords } from "@/words/ladder";
import { leagueManagerWords } from "@/words/league-management";
import { grantRole } from "@/words/club-roles";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactElement, ReactNode } from "react";
import { expect, mocked, waitFor } from "storybook/test";
import { joinNotices, leagueWords } from "@/words/leagues";
import { confirmScoresNotices, moveNotices, subsNotices } from "@/words/league-notices";
import { LeagueRefusal } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { SwitchForm } from "@/components/ui/switch-form";
import { queryOf } from "@/lib/__mocks__/landed";
import {
  approveLeagueJoinRequest,
  askToJoinLeague,
  assignLeagueManager,
  moveTeam,
  removeLeagueParticipant,
  renameLeague,
  setConfirmScores,
  setSubstitutesAllowed,
  unassignLeagueManager,
  withdrawTeam,
} from "@/lib/actions/leagues";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { pageNotices, type Query } from "@/lib/writes/core";

/** The League actions whose forms sit in a page, not a component (ADR-0042). */
const meta = {
  title: "Writes/League actions",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const LEAGUE = "00000000-0000-4000-8000-000000000002";
const PAGE = `/manage/leagues/${LEAGUE}`;
const TEAM = "00000000-0000-4000-8000-000000000003";
const ANN = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000a2";
const SAM = "00000000-0000-4000-8000-0000000000b1";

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

const onManagerPage = (form: ReactNode): ReactElement => (
  <div className="flex flex-col gap-4">
    <Landed shows={(query) => <LeagueRefusal query={query} />} />
    {form}
  </div>
);

interface Refusal {
  form: ReactNode;
  press: string;
  script: ApiScript;
  landed: string;
  says: RegExp;
}

const refusedOnManagerPage = ({ form, press, script, landed, says }: Refusal): Story => ({
  render: () => onManagerPage(form),
  beforeEach: () => scriptApi(script),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: press }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

const renameForm = (
  <form action={renameLeague}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="name" value={"Winter\tLadder"} />
    <SubmitButton pendingLabel={leagueManagerWords.saving}>{leagueManagerWords.save}</SubmitButton>
  </form>
);

export const NameRefused = refusedOnManagerPage({
  form: renameForm,
  press: leagueManagerWords.save,
  script: { "PUT /leagues/{leagueId}": { status: 400, body: { errors: { Name: ["A name has no tabs."] } } } },
  landed: `${PAGE}?notice=league.name`,
  says: /^That name didn't saveGive the league a name, up to 200 characters\.$/,
});

/**
 * A conflict the page has no words for: the layout says it didn't go through.
 */
export const RenameConflict: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Landed
        shows={(query) => {
          const notice = pageNotices.read(query);
          return notice && <ErrorState {...notice.words} />;
        }}
      />
      {renameForm}
    </div>
  ),
  beforeEach: () => scriptApi({ "PUT /leagues/{leagueId}": { status: 409, body: { type: "something-new" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.save }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That didn't go throughThings moved while you were looking\. Have a look and try again\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=page.conflict`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

const SubsForm = ({ allowed }: { allowed: boolean }): ReactNode => (
  <div className="flex flex-col gap-3">
    <Landed
      shows={(query) => {
        const notice = subsNotices.read(query);
        return notice && <p role="status">{notice.words}</p>;
      }}
    />
    <SwitchForm
      action={setSubstitutesAllowed}
      fields={{ leagueId: LEAGUE, allowed: String(allowed) }}
      label={leagueManagerWords.allowSubs}
      on={!allowed}
    >
      As it stands.
    </SwitchForm>
  </div>
);

const SUBS = "PUT /leagues/{leagueId}/substitutes";

export const SubsAllowed: Story = {
  render: () => <SubsForm allowed />,
  beforeEach: () => scriptApi({ [SUBS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: leagueManagerWords.allowSubs }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Players can bring in a sub now\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=subs.on`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/leagues/{leagueId}/substitutes", {
      params: { path: { leagueId: LEAGUE } },
      body: { allowed: true },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const SubsTurnedOff: Story = {
  render: () => <SubsForm allowed={false} />,
  beforeEach: () => scriptApi({ [SUBS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: leagueManagerWords.allowSubs }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(/^Done! No new subs from now on\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=subs.off`);
  },
};

const ConfirmForm = ({ confirm }: { confirm: boolean }): ReactNode => (
  <div className="flex flex-col gap-3">
    <Landed
      shows={(query) => {
        const notice = confirmScoresNotices.read(query);
        return notice && <p role="status">{notice.words}</p>;
      }}
    />
    <SwitchForm action={setConfirmScores} fields={{ leagueId: LEAGUE, confirm: String(confirm) }} label={ladderWords.confirm} on={!confirm}>
      As it stands.
    </SwitchForm>
  </div>
);

const confirmTurned = (confirm: boolean, notice: string, words: RegExp): Story => ({
  render: () => <ConfirmForm confirm={confirm} />,
  beforeEach: () => scriptApi({ "PUT /leagues/{leagueId}/confirm-scores": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: ladderWords.confirm }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(words);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=${notice}`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/leagues/{leagueId}/confirm-scores", {
      params: { path: { leagueId: LEAGUE } },
      body: { confirm },
    });
  },
});

export const ConfirmingTurnedOn = confirmTurned(
  true,
  "confirm-scores.on",
  /^Done! From now on, the other side is asked to confirm each score\.$/,
);

export const ConfirmingTurnedOff = confirmTurned(false, "confirm-scores.off", /^Done! New scores stand as they're entered\.$/);

const ASSIGN = "PUT /leagues/{leagueId}/managers/{userId}";

const assignForm = (
  <form action={assignLeagueManager}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="userId" value={SAM} />
    <SubmitButton variant="secondary" pendingLabel={leagueManagerWords.saving}>
      {grantRole("LeagueManager")}
    </SubmitButton>
  </form>
);

export const NoPlayerInClub = refusedOnManagerPage({
  form: assignForm,
  press: grantRole("LeagueManager"),
  script: { [ASSIGN]: { status: 409, body: { type: "no-player-in-club" } } },
  landed: `${PAGE}?notice=managers.no-player-in-club`,
  says: /^That didn't saveOnly someone with a player in the club can run one of its leagues, and they may have left it since\.$/,
});

export const NotALeagueManager = refusedOnManagerPage({
  form: assignForm,
  press: grantRole("LeagueManager"),
  script: { [ASSIGN]: { status: 409, body: { type: "not-a-league-manager" } } },
  landed: `${PAGE}?notice=managers.not-a-league-manager`,
  says: /^That didn't saveThey aren't a league manager here any more\. Only a manager of the club can make them one again\.$/,
});

/**
 * A lost race (a 403): nothing is said, and the page it comes back to says the
 * League isn't there.
 */
export const RunsItNoLonger: Story = {
  render: () => onManagerPage(assignForm),
  beforeEach: () => scriptApi({ [ASSIGN]: { status: 403 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: grantRole("LeagueManager") }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(PAGE));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};

const removeLabel = leagueManagerWords.removeManager({ who: "Sam Lee", runName: "Winter Ladder" });

export const SelfRemoval = refusedOnManagerPage({
  form: (
    <form action={unassignLeagueManager}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="userId" value={SAM} />
      <SubmitIconButton icon="trash" tone="danger" label={removeLabel} />
    </form>
  ),
  press: removeLabel,
  script: { "DELETE /leagues/{leagueId}/managers/{userId}": { status: 409, body: { type: "self-removal" } } },
  landed: `${PAGE}?notice=managers.self-removal`,
  says: /^That didn't saveYou can't take yourself off a league you run\. A manager of the club can\.$/,
});

const APPROVE = "PUT /leagues/{leagueId}/join-requests/{playerId}/approval";

const approveLabel = leagueManagerWords.approve(leagueManagerWords.pair({ player: "Ann Lee", partner: "Bob Ray" }));

const approveForm = (
  <form action={approveLeagueJoinRequest}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="playerId" value={ANN} />
    <SubmitButton pendingLabel={leagueManagerWords.approving} aria-label={approveLabel}>
      {leagueManagerWords.agree}
    </SubmitButton>
  </form>
);

export const PairCantBeApproved = refusedOnManagerPage({
  form: approveForm,
  press: approveLabel,
  script: { [APPROVE]: { status: 409, body: { type: "already-in-a-team" } } },
  landed: `${PAGE}?notice=entry.already-in-a-team`,
  says: /^That pair can't be approvedOne of them already has a partner in this league\. Unpair them first/,
});

export const PartnerLeftTheClub = refusedOnManagerPage({
  form: approveForm,
  press: approveLabel,
  script: { [APPROVE]: { status: 409, body: { type: "partner-not-a-club-member" } } },
  landed: `${PAGE}?notice=entry.partner-not-a-club-member`,
  says: /^That pair can't be approvedThe partner they named isn't a member of the club any more\./,
});

export const DecidedMeanwhile = refusedOnManagerPage({
  form: approveForm,
  press: approveLabel,
  script: { [APPROVE]: { status: 409, body: { type: "join-request-decided" } } },
  landed: `${PAGE}?notice=entry.conflict`,
  says: /^That didn't go throughSomeone else may have decided it first, or the player is no longer a member of the club\./,
});

export const RemoveOnTheLadder = refusedOnManagerPage({
  form: (
    <form action={removeLeagueParticipant}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="playerId" value={BOB} />
      <SubmitButton variant="danger" pendingLabel="Removing…">
        {leagueManagerWords.removeAction}
      </SubmitButton>
    </form>
  ),
  press: leagueManagerWords.removeAction,
  script: { "DELETE /leagues/{leagueId}/participants/{playerId}": { status: 409, body: { type: "on-the-ladder" } } },
  landed: `${PAGE}?notice=entry.on-the-ladder`,
  says: /^They're on the ladderOnce the league has started, a team on its ladder stays together and in the league\./,
});

const WITHDRAW = "PUT /leagues/{leagueId}/teams/{teamId}/withdrawal";

const withdrawForm = (
  <form action={withdrawTeam}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="teamId" value={TEAM} />
    <SubmitButton variant="danger" pendingLabel={leagueManagerWords.withdrawing}>
      {leagueManagerWords.leave}
    </SubmitButton>
  </form>
);

export const WithdrawnAlready = refusedOnManagerPage({
  form: withdrawForm,
  press: leagueManagerWords.leave,
  script: { [WITHDRAW]: { status: 409, body: { type: "already-withdrawn" } } },
  landed: `${PAGE}?notice=withdrawals.already-withdrawn`,
  says: /^That team has withdrawn alreadyThe lists below are up to date\.$/,
});

export const WithdrawOffTheLadder = refusedOnManagerPage({
  form: withdrawForm,
  press: leagueManagerWords.leave,
  script: { [WITHDRAW]: { status: 409, body: { type: "not-on-the-ladder" } } },
  landed: `${PAGE}?notice=withdrawals.not-on-the-ladder`,
  says: /^That team can't withdraw nowIt isn't on the ladder of an open Stage any more: the Stage has closed, or the league has ended\.$/,
});

const MOVE = "POST /leagues/{leagueId}/moves";

const LADDER = [{ teamId: TEAM, name: "Ann Lee & Bob Ray", division: 2 }];

const MoveCard = (): ReactNode => (
  <div className="flex flex-col gap-3">
    <Landed
      shows={(query) => {
        const notice = moveNotices.read(query);
        const moved = LADDER.find((team) => team.teamId === query.team);
        if (notice?.kind === "refused") return <ErrorState {...notice.words} />;
        return notice && moved && <p role="status">{notice.words(moved)}</p>;
      }}
    />
    <form action={moveTeam}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="teamId" value={TEAM} />
      <input type="hidden" name="toDivision" value="2" />
      <SubmitButton variant="secondary" pendingLabel={leagueManagerWords.moving}>
        {leagueManagerWords.move}
      </SubmitButton>
    </form>
  </div>
);

export const Moved: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.move }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Ann Lee & Bob Ray is in Division 2 now, at the bottom, with a game against everyone there still playing\. Its unplayed games in its old Division are gone\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?team=${TEAM}&notice=move.moved`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/leagues/{leagueId}/moves", {
      params: { path: { leagueId: LEAGUE } },
      body: { teamId: TEAM, toDivision: 2 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const MoveRefused: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 409, body: { type: "team-has-results" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.move }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That move didn't happenThat Team has a result this Stage, so it can't move now/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=move.team-has-results`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const MoveChanged: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 409, body: { type: "foursomes-fixed" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.move }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That move didn't happenThings moved while you were picking\. Have a look and try again\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=move.changed`);
  },
};

export const MoveInvalid: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 400, body: { errors: { toDivision: ["That Team is in Division 2 already."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueManagerWords.move }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/^That move didn't happenPick a Team and a different Division\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=move.invalid`);
  },
};

const ASK = "POST /leagues/{leagueId}/join-requests/{playerId}";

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

const AskWithBob = (): ReactNode => (
  <div className="flex flex-col gap-4">
    <Landed
      shows={(query) => {
        const notice = joinNotices.read(query);
        return notice && <ErrorState {...notice.words} />;
      }}
    />
    <form action={askToJoinLeague}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="playerId" value={ANN} />
      <input type="hidden" name="partnerId" value={BOB} />
      <SubmitButton pendingLabel={leagueWords.asking} aria-label={leagueWords.askLabel("Winter Doubles")}>
        {leagueWords.ask}
      </SubmitButton>
    </form>
  </div>
);

const askRefused = (reply: { status: number; body?: unknown }, notice: keyof typeof joinNotices.words.refused): Story => ({
  render: () => <AskWithBob />,
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, [ASK]: reply }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueWords.askLabel("Winter Doubles") }));
    const { title, description } = joinNotices.words.refused[notice];
    await expect(await canvas.findByRole("alert")).toHaveTextContent(title + description);
    await expect(redirect).toHaveBeenCalledWith(`/leagues?notice=join.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const PartnerInATeam = askRefused({ status: 409, body: { type: "partner-in-a-team" } }, "partner-in-a-team");

export const PartnerInARequest = askRefused({ status: 409, body: { type: "partner-in-a-request" } }, "partner-in-a-request");

export const NamedAsPartner = askRefused({ status: 409, body: { type: "named-as-partner" } }, "named-as-partner");

export const LeagueEnded = askRefused({ status: 409, body: { type: "league-ended" } }, "league-ended");

export const PartnerGone = askRefused({ status: 404 }, "partner-gone");

/** Asked already (another tab), which the Leagues page has no words for. Asking lands nowhere, so nothing is said. */
export const AskedAlready: Story = {
  render: () => <AskWithBob />,
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, [ASK]: { status: 409, body: { type: "already-asked" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueWords.askLabel("Winter Doubles") }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/leagues/{leagueId}/join-requests/{playerId}", {
      params: { path: { leagueId: LEAGUE, playerId: ANN } },
      body: { partnerId: BOB },
    });
    await expect(redirect).not.toHaveBeenCalled();
  },
};
