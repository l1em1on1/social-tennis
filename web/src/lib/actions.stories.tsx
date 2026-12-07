import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactNode } from "react";
import { expect, mocked, waitFor } from "storybook/test";
import { AdminRefusal } from "@/app/(app)/admin/notices";
import { teamNotices } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { ManageNotice } from "@/app/(app)/manage/notices";
import { Field, Input } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { addToClub, askToJoinClub, deleteUser, revokeAdmin, turnOnJoinLink, unpairTeam } from "@/lib/actions";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";

/**
 * The real server actions (#288, ADR-0042), each through every way its write can go, with the API's reply scripted:
 * the form each page has, pressed as a Manager or an Admin would. Where an action lands is the page's to show (the round
 * trips below aside), so these take no snapshot.
 */
const meta = {
  title: "Writes/Server actions",
  parameters: { chromatic: { disableSnapshot: true } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";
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

/** As on Manage, for a Club whose join link is off. */
const JoinLinkForm = () => (
  <form action={turnOnJoinLink}>
    <input type="hidden" name="clubId" value={CLUB} />
    <SubmitButton variant="secondary" pendingLabel="Turning on…">
      Turn on the join link
    </SubmitButton>
  </form>
);

/** As on the League's Manager page, for a Team not on the ladder. */
const UnpairForm = () => (
  <form action={unpairTeam}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="teamId" value={TEAM} />
    <SubmitIconButton icon="unlink" word="Unpair" label="Unpair Ana Ruiz & Ben Ode" />
  </form>
);

/** Quiet: only Manage refreshes, and the action returns. */
export const JoinLinkTurnedOn: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Turn on the join link" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/manage"));
    await expect(revalidatePath).toHaveBeenCalledOnce();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/join-link", { params: { path: { clubId: CLUB } } });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/** It tolerates nothing: any other answer is the error page's, and the error names the call. */
export const JoinLinkFails: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 404 } }),
  play: async () => {
    // Called as the form would, since it throws.
    await expect(turnOnJoinLink(formOf({ clubId: CLUB }))).rejects.toThrow(`PUT /clubs/${CLUB}/join-link failed with 404`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** An id the API couldn't have issued sends nothing (ADR-0027): the action returns. */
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

/** As on Manage, for a Club: someone added by email, with a name to add their Player now, or without one to let them in. */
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

/** Where an action landed, as Manage shows it: the redirect, pushed to the router, read by Manage's own notice. */
function ManageLanded() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <ManageNotice query={queryOf(landed)} /> : null;
}

const AddOnManage = () => (
  <div className="flex flex-col gap-4">
    <ManageLanded />
    <AddForm />
  </div>
);

/** Without a name, the address is let in: the whole app refreshes, then Manage says who, and what happens next. */
export const Invited: Story = {
  render: () => <AddOnManage />,
  beforeEach: () => scriptApi({ [INVITE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "sam@example.test");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(
      /^All set! sam@example\.test is pre-approved\. If they have a player/,
    );
    await expect(redirect).toHaveBeenCalledWith("/manage?email=sam%40example.test&notice=add.invited");
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/invites", {
      params: { path: { clubId: CLUB } },
      body: { email: "sam@example.test" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the address: Manage says to check it, and nothing refreshes. */
export const InviteRefused: Story = {
  render: () => <AddOnManage />,
  beforeEach: () => scriptApi({ [INVITE]: { status: 400, body: { errors: { Email: ["That isn't an email address."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "sam@example");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That email address didn't workCheck it for typos, then try again\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith("/manage?notice=add.email");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** With a name, that Player is added: Manage names them as the API holds them, so one the address had keeps its spelling. */
export const Added: Story = {
  render: () => <AddOnManage />,
  beforeEach: () =>
    scriptApi({ [ADD_PLAYER]: { status: 200, body: { playerId: "00000000-0000-4000-8000-0000000000a1", name: "Sam Morgan" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "alex@example.test");
    await userEvent.type(canvas.getByLabelText("Name (optional)"), "sam morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(/^Done! Sam Morgan is in the club\.$/);
    await expect(redirect).toHaveBeenCalledWith("/manage?name=Sam%20Morgan&notice=add.added");
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/players", {
      params: { path: { clubId: CLUB } },
      body: { name: "sam morgan", email: "alex@example.test" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the Player: Manage says to check the address and the name, and nothing refreshes. */
export const AddRefused: Story = {
  render: () => <AddOnManage />,
  beforeEach: () => scriptApi({ [ADD_PLAYER]: { status: 400, body: { errors: { Name: ["A name has no tabs."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Their email address"), "alex@example.test");
    await userEvent.type(canvas.getByLabelText("Name (optional)"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Add" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/^That player wasn't added/);
    await expect(redirect).toHaveBeenCalledWith("/manage?notice=add.player");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

const JOIN_CODE = "AbCdEfGhIjKlMnOpQrStUv";
const NOT_HELD = "00000000-0000-4000-8000-0000000000a2";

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

const USER = "00000000-0000-4000-8000-0000000000c1";
const REVOKE_ADMIN = "DELETE /users/{userId}/roles/{role}";
const REMOVE_USER = "DELETE /users/{userId}";

/** The search, Club and page of the Users list a form is on, as the Admin page's hidden fields keep them. */
interface AdminView {
  q: string;
  club: string;
  offset: string;
}

/** The second page of a search in one Club. */
const SEARCHED: AdminView = { q: "sam", club: CLUB, offset: "50" };
/** The first page, everyone. */
const EVERYONE: AdminView = { q: "", club: "", offset: "0" };

/** Where an action landed, as the Admin page shows it above its Clubs: the redirect, pushed to the router, read by its own refusal. */
function AdminLanded() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <AdminRefusal query={queryOf(landed)} /> : null;
}

/** As in a User's sheets on the Admin page: their id, and the view a refusal comes back to. */
const AdminUserForm = ({
  action,
  view,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  view: AdminView;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-4">
    <AdminLanded />
    <form action={action}>
      <input type="hidden" name="userId" value={USER} />
      <input type="hidden" name="q" value={view.q} />
      <input type="hidden" name="club" value={view.club} />
      <input type="hidden" name="offset" value={view.offset} />
      {children}
    </form>
  </div>
);

/** The Roles sheet's Remove admin. */
const RevokeAdminForm = ({ view }: { view: AdminView }) => (
  <AdminUserForm action={revokeAdmin} view={view}>
    <SubmitButton variant="secondary" fullWidth pendingLabel="Removing…">
      Remove admin<span className="sr-only"> from sam@example.test</span>
    </SubmitButton>
  </AdminUserForm>
);

/** The Remove sheet's Remove user. */
const RemoveUserForm = ({ view }: { view: AdminView }) => (
  <AdminUserForm action={deleteUser} view={view}>
    <SubmitButton variant="danger" fullWidth pendingLabel="Removing…">
      Remove user
    </SubmitButton>
  </AdminUserForm>
);

/** The words for a User kept, whichever of the API's refusals. */
const SAYS_USER_KEPT = /^That user wasn't removedThey're you, the only Admin, or an Admin in the app's configuration\.$/;

/**
 * The only Admin, or one by configuration, keeps the role: the API's 409 has no type of its own, so the web names it.
 * Admin comes back to the search, Club and page it was on, unrefreshed, and says why.
 */
export const AdminKept: Story = {
  render: () => <RevokeAdminForm view={SEARCHED} />,
  beforeEach: () =>
    scriptApi({ [REVOKE_ADMIN]: { status: 409, body: { title: "The Admin role can't be removed from this User.", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove admin from sam@example.test" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^The Admin role wasn't removedThat person is the only Admin, or is an Admin in the app's configuration\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`/admin?q=sam&club=${CLUB}&offset=50&notice=roles.admin-kept`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/users/{userId}/roles/{role}", {
      params: { path: { userId: USER, role: "Admin" } },
    });
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They became the only Admin meanwhile: the API's type travels, back to the same search, Club and page. */
export const LastAdmin: Story = {
  render: () => <RemoveUserForm view={SEARCHED} />,
  beforeEach: () =>
    scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "last-admin", title: "This User can't be deleted.", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith(`/admin?q=sam&club=${CLUB}&offset=50&notice=removal.last-admin`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** A 409 of a type the page has no words for, from the first page: the same words, under the web's name. */
export const UserKept: Story = {
  render: () => <RemoveUserForm view={EVERYONE} />,
  beforeEach: () => scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "something-new", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=removal.user-kept");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Another Admin removed them first: a lost race. The whole app refreshes, and the action returns, saying nothing. */
export const RemovedAlready: Story = {
  render: () => <RemoveUserForm view={SEARCHED} />,
  beforeEach: () => scriptApi({ [REMOVE_USER]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/users/{userId}", { params: { path: { userId: USER } } });
    await expect(redirect).not.toHaveBeenCalled();
  },
};
