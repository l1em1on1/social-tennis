import { leagueManagerWords } from "@/words/league-management";
import { homeWords } from "@/words/home";
import { manageWords } from "@/words/manage";
import { addNotices } from "@/words/manage-notices";
import { addAccountWords } from "@/words/add-account";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { headers } from "@storybook/nextjs-vite/headers.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { ClubNotice } from "@/app/(app)/manage/clubs/[clubId]/notices";
import { teamNotices } from "@/words/league-notices";
import { PlayerForm } from "@/components/player-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { SwitchForm } from "@/components/ui/switch-form";
import { queryOf } from "@/lib/__mocks__/landed";
import { addToClub, turnOnJoinLink } from "@/lib/actions/clubs";
import { askToJoinClub } from "@/lib/actions/players";
import { unpairTeam } from "@/lib/actions/leagues";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { JOIN_CODE_HEADER } from "@/lib/join";

/**
 * The real server actions (ADR-0042), with the API's reply scripted. How the
 * page looks where an action lands is that page's story.
 */
const meta = {
  title: "Writes/Server actions",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";
const CLUB_PAGE = `/manage/clubs/${CLUB}`;
const LEAGUE = "00000000-0000-4000-8000-000000000002";
const TEAM = "00000000-0000-4000-8000-000000000003";
const JOIN_LINK = "PUT /clubs/{clubId}/join-link";
const UNPAIR = "DELETE /leagues/{leagueId}/teams/{teamId}";

const formOf = (fields: Record<string, string>): FormData => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
};

const JoinLinkForm = (): ReactNode => (
  <SwitchForm action={turnOnJoinLink} fields={{ clubId: CLUB }} label={manageWords.toggle} on={false}>
    As it stands.
  </SwitchForm>
);

const unpairLabel = leagueManagerWords.unpairNamed("Ana Ruiz & Ben Ode");

const UnpairForm = (): ReactNode => (
  <form action={unpairTeam}>
    <input type="hidden" name="leagueId" value={LEAGUE} />
    <input type="hidden" name="teamId" value={TEAM} />
    <SubmitIconButton icon="unlink" word={leagueManagerWords.unpair} label={unpairLabel} />
  </form>
);

export const JoinLinkTurnedOn: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: manageWords.toggle }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE));
    await expect(revalidatePath).toHaveBeenCalledOnce();
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/join-link", { params: { path: { clubId: CLUB } } });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

const joinLinkQuietOn = (reply: ApiScript[typeof JOIN_LINK]): Story => ({
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: reply }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: manageWords.toggle }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE));
    await expect(redirect).not.toHaveBeenCalled();
  },
});

export const JoinLinkGone = joinLinkQuietOn({ status: 404 });

export const JoinLinkConflict = joinLinkQuietOn({ status: 409, body: { type: "something-new" } });

/** It tolerates no other status, and the error names the call. */
export const JoinLinkFails: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 403 } }),
  play: async () => {
    await expect(turnOnJoinLink(formOf({ clubId: CLUB }))).rejects.toThrow(`PUT /clubs/${CLUB}/join-link failed with 403`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const SignedOut: Story = {
  render: () => <JoinLinkForm />,
  beforeEach: () => scriptApi({ [JOIN_LINK]: { status: 401 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch", { name: manageWords.toggle }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/login"));
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const JoinLinkNotAnId: Story = {
  render: () => <JoinLinkForm />,
  play: async () => {
    await turnOnJoinLink(formOf({ clubId: "../clubs" }));
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const Unpaired: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: unpairLabel }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/leagues/{leagueId}/teams/{teamId}", {
      params: { path: { leagueId: LEAGUE, teamId: TEAM } },
    });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/**
 * Refused with a type the page has words for, so the notice carries the API's
 * own code.
 */
export const UnpairOnTheLadder: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 409, body: { type: "on-the-ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: unpairLabel }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}?notice=teams.on-the-ladder`));
    await expect(mocked(redirect).mock.results[0]?.type).toBe("throw");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/**
 * Refused with no type, so the notice carries the web's name for a bare 409.
 */
export const UnpairConflict: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 409, body: { type: "something-new" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: unpairLabel }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}?notice=teams.conflict`));
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const UnpairedAlready: Story = {
  render: () => <UnpairForm />,
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: unpairLabel }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(redirect).not.toHaveBeenCalled();
  },
};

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

function LeaguePageNotice(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const notice = typeof landed === "string" ? teamNotices.read(queryOf(landed)) : undefined;
  return notice ? <ErrorState {...notice.words} /> : null;
}

export const UnpairRoundTrip: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <LeaguePageNotice />
      <UnpairForm />
    </div>
  ),
  beforeEach: () => scriptApi({ [UNPAIR]: { status: 409, body: { type: "on-the-ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("alert")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: unpairLabel }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("They're on the ladder");
    await expect(alert).toHaveTextContent(/^They're on the ladderOnce the league has started, a team on its ladder stays together/);
    await expect(getRouter().push).toHaveBeenCalledWith(`/manage/leagues/${LEAGUE}?notice=teams.on-the-ladder`, {});
  },
};

const INVITE = "POST /clubs/{clubId}/invites";
const ADD_PLAYER = "POST /clubs/{clubId}/players";

const AddForm = (): ReactNode => (
  <form action={addToClub} className="flex flex-col gap-3">
    <input type="hidden" name="clubId" value={CLUB} />
    <Field id="add-email" label={manageWords.email}>
      {(control) => <Input {...control} name="email" type="email" required autoComplete="off" />}
    </Field>
    <Field id="add-name" label={manageWords.name}>
      {(control) => <Input {...control} name="name" maxLength={100} autoComplete="off" />}
    </Field>
    <SubmitButton variant="secondary" pendingLabel={addAccountWords.adding}>
      {manageWords.add}
    </SubmitButton>
  </form>
);

function ClubPageLanded(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <ClubNotice query={queryOf(landed)} /> : null;
}

const AddOnClubPage = (): ReactNode => (
  <div className="flex flex-col gap-4">
    <ClubPageLanded />
    <AddForm />
  </div>
);

export const Invited: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () => scriptApi({ [INVITE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(manageWords.email), "sam@example.test");
    await userEvent.click(canvas.getByRole("button", { name: manageWords.add }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(addAccountWords.done);
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=add.invited`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/invites", {
      params: { path: { clubId: CLUB } },
      body: { email: "sam@example.test" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const InviteRefused: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () => scriptApi({ [INVITE]: { status: 400, body: { errors: { Email: ["That isn't an email address."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(manageWords.email), "sam@example");
    await userEvent.click(canvas.getByRole("button", { name: manageWords.add }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      addNotices.words.refused.email.title + addNotices.words.refused.email.description,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=add.email`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const Added: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () =>
    scriptApi({ [ADD_PLAYER]: { status: 200, body: { playerId: "00000000-0000-4000-8000-0000000000a1", name: "Sam Morgan" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(manageWords.email), "alex@example.test");
    await userEvent.type(canvas.getByLabelText(manageWords.name), "sam morgan");
    await userEvent.click(canvas.getByRole("button", { name: manageWords.add }));
    await expect(await canvas.findByRole("status")).toHaveTextContent("Sam Morgan");
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?name=Sam%20Morgan&notice=add.added`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/players", {
      params: { path: { clubId: CLUB } },
      body: { name: "sam morgan", email: "alex@example.test" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const AddRefused: Story = {
  render: () => <AddOnClubPage />,
  beforeEach: () => scriptApi({ [ADD_PLAYER]: { status: 400, body: { errors: { Name: ["A name has no tabs."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(manageWords.email), "alex@example.test");
    await userEvent.type(canvas.getByLabelText(manageWords.name), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: manageWords.add }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(addNotices.words.refused.player.title);
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=add.player`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

const JOIN_CODE = "AbCdEfGhIjKlMnOpQrStUv";
const NOT_HELD = "00000000-0000-4000-8000-0000000000a2";

export const SignedOutOnAJoinLink: Story = {
  render: () => <PlayerForm id="welcome-name" label={homeWords.name} submitLabel={homeWords.save} from={`/join/${JOIN_CODE}`} />,
  beforeEach: () => {
    const unscript = scriptApi({ "POST /players": { status: 401 } });
    headers().set(JOIN_CODE_HEADER, JOIN_CODE);
    return () => {
      headers().delete(JOIN_CODE_HEADER);
      unscript();
    };
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(homeWords.name), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: homeWords.save }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/login?join=${JOIN_CODE}`));
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

const AskForm = (): ReactNode => (
  <form action={askToJoinClub}>
    <input type="hidden" name="code" value={JOIN_CODE} />
    <input type="hidden" name="playerId" value={NOT_HELD} />
    <SubmitButton fullWidth pendingLabel={homeWords.asking}>
      {homeWords.submit("Riverside Tennis Club")}
    </SubmitButton>
  </form>
);

/** As from a form changed by hand. */
export const AskForAPlayerNotHeld: Story = {
  render: () => <AskForm />,
  beforeEach: () =>
    scriptApi({
      "GET /auth/me": {
        status: 200,
        body: {
          userId: "u1",
          email: "alex@example.test",
          admin: false,
          manages: false,
          managesClub: false,
          managesSocials: false,
          managesCoaching: false,
        },
      },
      "GET /players": {
        status: 200,
        body: { players: [{ id: "00000000-0000-4000-8000-0000000000a1", name: "Alex Morgan", gender: null, clubs: [] }] },
      },
    }),
  play: async () => {
    await askToJoinClub(formOf({ code: JOIN_CODE, playerId: NOT_HELD }));
    await expect(apiCall).toHaveBeenCalledWith("GET", "/players", expect.anything());
    await expect(apiCall).not.toHaveBeenCalledWith("PUT", expect.anything(), expect.anything());
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};
