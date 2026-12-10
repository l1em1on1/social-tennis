import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactNode } from "react";
import { expect, mocked, waitFor } from "storybook/test";
import { joinNotices } from "@/app/(app)/leagues/notices";
import { LeagueRefusal, moveNotices, subsNotices } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  approveLeagueJoinRequest,
  askToJoinLeague,
  assignLeagueManager,
  moveTeam,
  removeLeagueParticipant,
  renameLeague,
  setSubstitutesAllowed,
  unassignLeagueManager,
  withdrawTeam,
} from "@/lib/actions";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { pageNotices, type Query } from "@/lib/writes/core";

/**
 * The League actions whose forms sit in a page, not a component (#288, ADR-0042): the League's Manager page, and
 * the Leagues page's ask to join. Each refusal and confirmation makes the round trip: the API's reply scripted, the
 * button pressed, the redirect, and the words the page reads from it through its own declaration. Those pages are
 * snapshotted from e2e, so these take no snapshot.
 */
const meta = {
  title: "Writes/League actions",
  parameters: { chromatic: { disableSnapshot: true } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const LEAGUE = "00000000-0000-4000-8000-000000000002";
const PAGE = `/manage/leagues/${LEAGUE}`;
const TEAM = "00000000-0000-4000-8000-000000000003";
const ANN = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000a2";
const SAM = "00000000-0000-4000-8000-0000000000b1";

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/**
 * Where the action landed, as the page shows it: Storybook's redirect boundary pushes the action's `redirect` to the
 * router, then mounts the story again, which reads that query.
 */
function Landed({ shows }: { shows: (query: Query) => ReactNode }) {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      {shows(queryOf(landed))}
    </div>
  ) : null;
}

/** The form, below what the League's Manager page says above its cards. */
const onManagerPage = (form: ReactNode) => (
  <div className="flex flex-col gap-4">
    <Landed shows={(query) => <LeagueRefusal query={query} />} />
    {form}
  </div>
);

/** A refusal's round trip, on the League's Manager page. */
interface Refusal {
  form: ReactNode;
  press: string;
  script: ApiScript;
  /** Where it lands, with its notice. */
  landed: string;
  says: RegExp;
}

/** Pressed: the API refuses, and the page it lands on, unrefreshed, says why above its cards. */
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

/** The rename sheet's form (#153). */
const renameForm = (
  <form action={renameLeague}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="name" value={"Winter\tLadder"} />
    <SubmitButton pendingLabel="Saving…">Save name</SubmitButton>
  </form>
);

/** The API refused the name: the page says what it takes. */
export const NameRefused = refusedOnManagerPage({
  form: renameForm,
  press: "Save name",
  script: { "PUT /leagues/{leagueId}": { status: 400, body: { errors: { Name: ["A name has no tabs."] } } } },
  landed: `${PAGE}?notice=league.name`,
  says: /^That name didn't saveGive the league a name, up to 200 characters\.$/,
});

/** A conflict the page has no words for, from a write that lands on it: the layout says it didn't go through. */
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
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That didn't go throughThings moved while you were looking\. Have a look and try again\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=page.conflict`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** The Subs card's form (#11): it says which way it went, in the card. */
const SubsForm = ({ allowed }: { allowed: boolean }) => (
  <div className="flex flex-col gap-3">
    <Landed
      shows={(query) => {
        const notice = subsNotices.read(query);
        return notice && <p role="status">{notice.words}</p>;
      }}
    />
    <form action={setSubstitutesAllowed}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="allowed" value={String(allowed)} />
      <SubmitButton variant="secondary" pendingLabel="Saving…">
        {allowed ? "Allow subs" : "Turn subs off"}
      </SubmitButton>
    </form>
  </div>
);

const SUBS = "PUT /leagues/{leagueId}/substitutes";

/** Allowed: the whole app refreshes, since every Game's Match screen offers a sub now, and the card says so. */
export const SubsAllowed: Story = {
  render: () => <SubsForm allowed />,
  beforeEach: () => scriptApi({ [SUBS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Allow subs" }));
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

/** Turned off: the card says no new subs. */
export const SubsTurnedOff: Story = {
  render: () => <SubsForm allowed={false} />,
  beforeEach: () => scriptApi({ [SUBS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Turn subs off" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(/^Done! No new subs from now on\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=subs.off`);
  },
};

const ASSIGN = "PUT /leagues/{leagueId}/managers/{userId}";

/** The Managers card's form (#341), with someone picked. */
const assignForm = (
  <form action={assignLeagueManager}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="userId" value={SAM} />
    <SubmitButton variant="secondary" pendingLabel="Saving…">
      Make league manager
    </SubmitButton>
  </form>
);

/** They have no player in the Club any more: the API's type travels. */
export const NoPlayerInClub = refusedOnManagerPage({
  form: assignForm,
  press: "Make league manager",
  script: { [ASSIGN]: { status: 409, body: { type: "no-player-in-club" } } },
  landed: `${PAGE}?notice=managers.no-player-in-club`,
  says: /^That didn't saveOnly someone with a player in the club can run one of its leagues, and they may have left it since\.$/,
});

/** A League's own manager gives it to someone who isn't a League manager (any more). */
export const NotALeagueManager = refusedOnManagerPage({
  form: assignForm,
  press: "Make league manager",
  script: { [ASSIGN]: { status: 409, body: { type: "not-a-league-manager" } } },
  landed: `${PAGE}?notice=managers.not-a-league-manager`,
  says: /^That didn't saveThey aren't a league manager here any more\. Only a manager of the club can make them one again\.$/,
});

/**
 * They don't run it any more themselves (a 403): a lost race. The whole app refreshes, then the page comes back with
 * nothing said, where it says the League isn't there.
 */
export const RunsItNoLonger: Story = {
  render: () => onManagerPage(assignForm),
  beforeEach: () => scriptApi({ [ASSIGN]: { status: 403 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Make league manager" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(PAGE));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};

/** Its own managers can't take it from themselves, and aren't offered it; a refusal says so all the same. */
export const SelfRemoval = refusedOnManagerPage({
  form: (
    <form action={unassignLeagueManager}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="userId" value={SAM} />
      <SubmitIconButton icon="cross" tone="danger" label="Remove Sam Lee as a manager of Winter Ladder" />
    </form>
  ),
  press: "Remove Sam Lee as a manager of Winter Ladder",
  script: { "DELETE /leagues/{leagueId}/managers/{userId}": { status: 409, body: { type: "self-removal" } } },
  landed: `${PAGE}?notice=managers.self-removal`,
  says: /^That didn't saveYou can't take yourself off a league you run\. A manager of the club can\.$/,
});

const APPROVE = "PUT /leagues/{leagueId}/join-requests/{playerId}/approval";

/** A Join Request's Approve, for Ann, who asked with Bob. */
const approveForm = (
  <form action={approveLeagueJoinRequest}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="playerId" value={ANN} />
    <SubmitButton pendingLabel="Approving…" aria-label="Approve Ann Lee with Bob Ray">
      Approve
    </SubmitButton>
  </form>
);

/** Bob has a partner in the League already: the pair can't be approved, and pressing again won't help. */
export const PairCantBeApproved = refusedOnManagerPage({
  form: approveForm,
  press: "Approve Ann Lee with Bob Ray",
  script: { [APPROVE]: { status: 409, body: { type: "already-in-a-team" } } },
  landed: `${PAGE}?notice=entry.already-in-a-team`,
  says: /^That pair can't be approvedOne of them already has a partner in this league\. Unpair them first/,
});

/** Bob left the Club since he was named. */
export const PartnerLeftTheClub = refusedOnManagerPage({
  form: approveForm,
  press: "Approve Ann Lee with Bob Ray",
  script: { [APPROVE]: { status: 409, body: { type: "partner-not-a-club-member" } } },
  landed: `${PAGE}?notice=entry.partner-not-a-club-member`,
  says: /^That pair can't be approvedThe partner they named isn't a member of the club any more\./,
});

/** Another Manager decided it first: a conflict the page has no words of its own for. */
export const DecidedMeanwhile = refusedOnManagerPage({
  form: approveForm,
  press: "Approve Ann Lee with Bob Ray",
  script: { [APPROVE]: { status: 409, body: { type: "join-request-decided" } } },
  landed: `${PAGE}?notice=entry.conflict`,
  says: /^That didn't go throughSomeone else may have decided it first, or the player is no longer a member of the club\./,
});

/** Removing a Player whose Team is on the ladder (#7): withdraw it instead. */
export const RemoveOnTheLadder = refusedOnManagerPage({
  form: (
    <form action={removeLeagueParticipant}>
      <input type="hidden" name="leagueId" value={LEAGUE} />
      <input type="hidden" name="playerId" value={BOB} />
      <SubmitButton variant="danger" pendingLabel="Removing…">
        Remove from league
      </SubmitButton>
    </form>
  ),
  press: "Remove from league",
  script: { "DELETE /leagues/{leagueId}/participants/{playerId}": { status: 409, body: { type: "on-the-ladder" } } },
  landed: `${PAGE}?notice=entry.on-the-ladder`,
  says: /^They're on the ladderOnce the league has started, a team on its ladder stays together and in the league\./,
});

const WITHDRAW = "PUT /leagues/{leagueId}/teams/{teamId}/withdrawal";

/** The Withdraw sheet's form (#21). */
const withdrawForm = (
  <form action={withdrawTeam}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="teamId" value={TEAM} />
    <SubmitButton variant="danger" pendingLabel="Withdrawing…">
      Withdraw from the league
    </SubmitButton>
  </form>
);

/** Withdrawn already is what they wanted: like a 404, the whole app refreshes and nothing is said. */
export const WithdrawnAlready: Story = {
  render: () => onManagerPage(withdrawForm),
  beforeEach: () => scriptApi({ [WITHDRAW]: { status: 409, body: { type: "already-withdrawn" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Withdraw from the league" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** The Stage closed since the page loaded: the Team isn't on an open Stage's ladder any more. */
export const WithdrawOffTheLadder = refusedOnManagerPage({
  form: withdrawForm,
  press: "Withdraw from the league",
  script: { [WITHDRAW]: { status: 409, body: { type: "not-on-the-ladder" } } },
  landed: `${PAGE}?notice=withdrawals.not-on-the-ladder`,
  says: /^That team can't withdraw nowIt isn't on the ladder of an open Stage any more: the Stage has closed, or the league has ended\.$/,
});

const MOVE = "POST /leagues/{leagueId}/moves";

/** The ladder's Teams, as the Move card finds the one moved. */
const LADDER = [{ teamId: TEAM, name: "Ann Lee & Bob Ray", division: 2 }];

/** The Move card (#10), as the page has it: what it says above its form, then the form with a Team and Division picked. */
const MoveCard = () => (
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
      <SubmitButton variant="secondary" pendingLabel="Moving…">
        Move
      </SubmitButton>
    </form>
  </div>
);

/** Moved: the whole app refreshes, and the card names the Team, which travels beside the notice, and where it is now. */
export const Moved: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Ann Lee & Bob Ray is in Division 2 now, at the bottom, with a game against everyone there\. Its unplayed games in its old Division are gone\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?team=${TEAM}&notice=move.moved`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/leagues/{leagueId}/moves", {
      params: { path: { leagueId: LEAGUE } },
      body: { teamId: TEAM, toDivision: 2 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Refused by a type the card has words for: it travels as the API's own, and nothing refreshes. */
export const MoveRefused: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 409, body: { type: "team-has-results" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That move didn't happenThat Team has a result this Stage, so it can't move now/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=move.team-has-results`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Refused by a type it has no words for (a Foursomes Division is fixed): things moved. */
export const MoveChanged: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 409, body: { type: "foursomes-fixed" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That move didn't happenThings moved while you were picking\. Have a look and try again\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=move.changed`);
  },
};

/** The API refused the Division: pick another. */
export const MoveInvalid: Story = {
  render: () => <MoveCard />,
  beforeEach: () => scriptApi({ [MOVE]: { status: 400, body: { errors: { toDivision: ["That Team is in Division 2 already."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/^That move didn't happenPick a Team and a different Division\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=move.invalid`);
  },
};

const ASK = "POST /leagues/{leagueId}/join-requests";

/** The login asking holds Ann. */
const ANN_SIGNED_IN: ApiScript = {
  "GET /auth/me": {
    status: 200,
    body: { userId: "u1", email: "ann@example.test", admin: false, manages: false, managesClub: false, managesSocials: false },
  },
  "GET /players": { status: 200, body: { players: [{ id: ANN, name: "Ann Lee", gender: null, clubs: [] }] } },
};

/** As on the Leagues page, for a doubles League Ann can join, asking with Bob, and what the page says above it. */
const AskWithBob = () => (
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
      <SubmitButton pendingLabel="Asking…" aria-label="Ask to join Winter Doubles">
        Ask to join
      </SubmitButton>
    </form>
  </div>
);

/** Refused about the partner: back to the Leagues page, unrefreshed, saying why. */
const askRefused = (reply: { status: number; body?: unknown }, notice: string, says: RegExp): Story => ({
  render: () => <AskWithBob />,
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, [ASK]: reply }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask to join Winter Doubles" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`/leagues?notice=join.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** Bob has a partner in the League already. */
export const PartnerInATeam = askRefused(
  { status: 409, body: { type: "partner-in-a-team" } },
  "partner-in-a-team",
  /^That request didn't go throughThat partner's got a partner in this league already\. Pick someone else, or ask alone\.$/,
);

/** Bob is in a request to join already. */
export const PartnerInARequest = askRefused(
  { status: 409, body: { type: "partner-in-a-request" } },
  "partner-in-a-request",
  /^That request didn't go throughThat partner's in a request to join this league already/,
);

/** Someone asked with Ann already. */
export const NamedAsPartner = askRefused(
  { status: 409, body: { type: "named-as-partner" } },
  "named-as-partner",
  /^That request didn't go throughSomeone's already asked to join this league with you\./,
);

/** Bob left the Club since the page loaded: the API doesn't know him (404). */
export const PartnerGone = askRefused(
  { status: 404 },
  "partner-gone",
  /^That request didn't go throughThat partner isn't a member of the club any more\. Pick someone else\.$/,
);

/** A conflict the Leagues page has no words for. Asking lands nowhere, so it's quiet: the refreshed page says how things are. */
export const AskConflict: Story = {
  render: () => <AskWithBob />,
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, [ASK]: { status: 409, body: { type: "not-a-doubles-league" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask to join Winter Doubles" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** Asked already (another tab), which the action declares already so. The whole app refreshes, and nothing is said. */
export const AskedAlready: Story = {
  render: () => <AskWithBob />,
  beforeEach: () => scriptApi({ ...ANN_SIGNED_IN, [ASK]: { status: 409, body: { type: "already-asked" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Ask to join Winter Doubles" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/leagues/{leagueId}/join-requests", {
      params: { path: { leagueId: LEAGUE } },
      body: { playerId: ANN, partnerId: BOB },
    });
    await expect(redirect).not.toHaveBeenCalled();
  },
};
