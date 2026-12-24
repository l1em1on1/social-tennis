import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { headers } from "@storybook/nextjs-vite/headers.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { ClubNotice } from "@/app/(app)/manage/clubs/[clubId]/notices";
import { teamNotices } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { PlayerForm } from "@/components/player-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { SwitchForm } from "@/components/ui/switch-form";
import { addToClub, turnOnJoinLink } from "@/lib/actions/clubs";
import { askToJoinClub } from "@/lib/actions/players";
import { unpairTeam } from "@/lib/actions/leagues";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { JOIN_CODE_HEADER } from "@/lib/join";

/**
 * The real server actions (ADR-0042), each through every way its write can go, with the API's reply scripted:
 * the form each page has, pressed as a Manager would. Where an action lands is the page's to show (the round trip
 * below aside), so these take no snapshot.
 */
const meta = {
  title: "Writes/Server actions",
  parameters: { chromatic: { disableSnapshot: true } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";
const CLUB_PAGE = `/manage/clubs/${CLUB}`;
const LEAGUE = "00000000-0000-4000-8000-000000000002";
const TEAM = "00000000-0000-4000-8000-000000000003";
const JOIN_LINK = "PUT /clubs/{clubId}/join-link";
const UNPAIR = "DELETE /leagues/{leagueId}/teams/{teamId}";

/** A form's fields, as a page's form sends them. */
const formOf = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
};

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** As on the page of a Club whose join link is off. */
const JoinLinkForm = (): ReactNode => (
  <SwitchForm action={turnOnJoinLink} fields={{ clubId: CLUB }} label="People can ask to join with a link" on={false}>
    As it stands.
  </SwitchForm>
);

/** As on the League's Manager page, for a Team not on the ladder. */
const UnpairForm = () => (
  <form action={unpairTeam}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="teamId" value={TEAM} />
    <SubmitIconButton icon="unlink" word="Unpair" label="Unpair Ana Ruiz & Ben Ode" />
  </form>
);

/** Quiet: only the Club's page refreshes, and the action returns. */
export const JoinLinkTurnedOn: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "People can ask to join with a link" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE));
    await expect(revalidatePath).toHaveBeenCalledOnce();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/join-link", { params: { path: { clubId: CLUB } } });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** The join link's write, answered with a status it stays quiet about: the page refreshes, and nothing is said. */
const joinLinkQuietOn = (reply: ApiScript[typeof JOIN_LINK]): Story => ({
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: reply }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "People can ask to join with a link" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE));
    await expect(redirect).not.toHaveBeenCalled();
  },
});

/** The Club went, or they don't manage it any more. */
export const JoinLinkGone = joinLinkQuietOn({ status: 404 });

/** A conflict, whatever its type. */
export const JoinLinkConflict = joinLinkQuietOn({ status: 409, body: { type: "something-new" } });

/** It tolerates nothing else: any other answer is the error page's, and the error names the call. */
export const JoinLinkFails: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 403 } }),
  play: async () => {
    // Called as the form would, since it throws.
    await expect(turnOnJoinLink(formOf({ clubId: CLUB }))).rejects.toThrow(`PUT /clubs/${CLUB}/join-link failed with 403`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** The session has gone since the page loaded (a 401): to sign in, as a page load would be, and nothing refreshes. */
export const SignedOut: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 401 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "People can ask to join with a link" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/login"));
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** An id the API couldn't have issued sends nothing (ADR-0004): the action returns. */
export const JoinLinkNotAnId: Story = {
  render: () => <JoinLinkForm />,
  play: async () => {
    await turnOnJoinLink(formOf({ clubId: "../clubs" }));
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Unpaired: the whole app refreshes, and the action returns to the page it was on. */
export const Unpaired: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Unpair Ana Ruiz & Ben Ode" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/leagues/{leagueId}/teams/{teamId}", {
      params: { path: { leagueId: LEAGUE, teamId: TEAM } },
    });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** Refused with a type the page has words for: it travels as the API's own, and nothing refreshes. */
export const UnpairOnTheLadder: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 409, body: { type: "on-the-ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Unpair Ana Ruiz & Ben Ode" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}?notice=teams.on-the-ladder`));
    // `redirect` throws, as Next's does: nothing after it ran.
    await expect(mocked(redirect).mock.results[0]?.type).toBe("throw");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Refused with no type, or one the page has no words for: the web's name for a bare 409. */
export const UnpairConflict: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 409, body: { type: "something-new" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Unpair Ana Ruiz & Ben Ode" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}?notice=teams.conflict`));
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Gone already (another Manager, another tab): a lost race. The whole app refreshes, and nothing is said. */
export const UnpairedAlready: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Unpair Ana Ruiz & Ben Ode" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** Anything else is the error page's, and the error names the call. */
export const UnpairFails: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 403 } }),
  play: async () => {
    await expect(unpairTeam(formOf({ leagueId: LEAGUE, teamId: TEAM }))).rejects.toThrow(
      `DELETE /leagues/${LEAGUE}/teams/${TEAM} failed with 403`,
    );
    await expect(revalidatePath).not.toHaveBeenCalled();
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/**
 * Where an action landed, as the League's page shows it: Storybook's redirect boundary pushes the action's
 * `redirect` to the router, then mounts the story again, which reads that query through the page's own declaration.
 */
function LeaguePageNotice() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const notice = typeof landed === "string" ? teamNotices.read(queryOf(landed)) : undefined;
  return notice ? <ErrorState {...notice.words} /> : null;
}

/** The page side, as a round trip: the action's redirect, read by the League page's declaration, and its words. */
export const UnpairRoundTrip: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => (
    <div className="flex flex-col gap-4">
      <LeaguePageNotice />
      <UnpairForm />
    </div>
  ),
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 409, body: { type: "on-the-ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("alert")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Unpair Ana Ruiz & Ben Ode" }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("They're on the ladder");
    await expect(alert).toHaveTextContent(/^They're on the ladderOnce the league has started, a team on its ladder stays together/);
    await expect(getRouter().push).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}?notice=teams.on-the-ladder`, {});
  },
};

const INVITE = "POST /clubs/{clubId}/invites";
const ADD_PLAYER = "POST /clubs/{clubId}/players";

/** As on a Club's page: someone added by email, with a name to add their Player now, or without one to let them in. */
const AddForm = () => (
  <form action={addToClub} className="flex flex-col gap-3">
    <input type="hidden" name="clubId" value={CLUB} />
    <Field id="add-email" label="Their email address">
      {(control) => <Input {...control} name="email" type="email" required autoComplete="off" />}
    </Field>
    <Field id="add-name" label="Name (optional)">
      {(control) => <Input {...control} name="name" maxLength={100} autoComplete="off" />}
    </Field>
    <SubmitButton variant="secondary" pendingLabel="Adding…">
      Add
    </SubmitButton>
  </form>
);

/** Where an action landed, as the Club's page shows it: the redirect, pushed to the router, read by the page's own notice. */
function ClubPageLanded() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <ClubNotice query={queryOf(landed)} /> : null;
}

const AddOnClubPage = () => (
  <div className="flex flex-col gap-4">
    <ClubPageLanded />
    <AddForm />
  </div>
);

/** Without a name, the address is let in: the whole app refreshes, then the page says who, and what happens next. */
export const Invited: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () => scriptApi({ [INVITE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "sam@example.test");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(
      /^All set! sam@example\.test is pre-approved\. If they have a player/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?email=sam%40example.test&notice=add.invited`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/invites", {
      params: { path: { clubId: CLUB } },
      body: { email: "sam@example.test" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the address: the page says to check it, and nothing refreshes. */
export const InviteRefused: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () => scriptApi({ [INVITE]: { status: 400, body: { errors: { Email: ["That isn't an email address."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "sam@example");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That email address didn't workCheck it for typos, then try again\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=add.email`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** With a name, that Player is added: the page names them as the API holds them, so one the address had keeps its spelling. */
export const Added: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () =>
    scriptApi({ [ADD_PLAYER]: { status: 200, body: { playerId: "00000000-0000-4000-8000-0000000000a1", name: "Sam Morgan" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "alex@example.test");
    await userEvent.type(canvas.getByLabelText("Name (optional)"), "sam morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(/^Done! Sam Morgan is in the club\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?name=Sam%20Morgan&notice=add.added`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/players", {
      params: { path: { clubId: CLUB } },
      body: { name: "sam morgan", email: "alex@example.test" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the Player: the page says to check the address and the name, and nothing refreshes. */
export const AddRefused: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () => scriptApi({ [ADD_PLAYER]: { status: 400, body: { errors: { Name: ["A name has no tabs."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "alex@example.test");
    await userEvent.type(canvas.getByLabelText("Name (optional)"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/^That player wasn't added/);
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=add.player`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

const JOIN_CODE = "AbCdEfGhIjKlMnOpQrStUv";
const NOT_HELD = "00000000-0000-4000-8000-0000000000a2";

/** The session gone on a join link's page: to sign in with the link's code, which the proxy puts on the request. */
export const SignedOutOnAJoinLink: Story = {
  render: () => <PlayerForm id="welcome-name" label="Your name" submitLabel="Save my name" from={`/join/${JOIN_CODE}`} />,
  beforeEach: () => {
    const unscript = scriptApi({ "POST /players": { status: 401 } });
    headers().set(JOIN_CODE_HEADER, JOIN_CODE);
    return () => {
      headers().delete(JOIN_CODE_HEADER);
      unscript();
    };
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Your name"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Save my name" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/login?join=${JOIN_CODE}`));
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** As on a join link's page, with a Player id changed by hand. */
const AskForm = () => (
  <form action={askToJoinClub}>
    <input type="hidden" name="code" value={JOIN_CODE} />
    <input type="hidden" name="playerId" value={NOT_HELD} />
    <SubmitButton fullWidth pendingLabel="Asking…">
      Ask to join Riverside Tennis Club
    </SubmitButton>
  </form>
);

/**
 * Asking to join through a link for a Player this login doesn't hold (a form changed by hand): `getViewer` says whose
 * the login's Players are, and nothing is sent.
 */
export const AskForAPlayerNotHeld: Story = {
  render: () => <AskForm />,
  beforeEach: () =>
    scriptApi({
      "GET /auth/me": {
        status: 200,
        body: { userId: "u1", email: "alex@example.test", admin: false, manages: false, managesClub: false, managesSocials: false },
      },
      "GET /players": {
        status: 200,
        body: { players: [{ id: "00000000-0000-4000-8000-0000000000a1", name: "Alex Morgan", gender: null, clubs: [] }] },
      },
    }),
  play: async () => {
    // Called as the form would, so the play knows when it's done.
    await askToJoinClub(formOf({ code: JOIN_CODE, playerId: NOT_HELD }));
    await expect(apiCall).toHaveBeenCalledWith("GET", "/players", expect.anything());
    await expect(apiCall).not.toHaveBeenCalledWith("PUT", expect.anything(), expect.anything());
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};
