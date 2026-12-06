import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { teamNotices } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { turnOnJoinLink, unpairTeam } from "@/lib/actions";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";

/**
 * The real server actions (#288, ADR-0042), each through every way its write can go, with the API's reply scripted:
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
