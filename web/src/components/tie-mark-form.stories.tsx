import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { ErrorState } from "@/components/ui/states";
import { markTie } from "@/lib/actions/leagues";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { TieMarkForm } from "./tie-mark-form";
import { tieNotices } from "./tie-mark-notices";

const names = { t1: "Bob Hart", t2: "Cat Shaw", t3: "Dan Moss" };

const meta = {
  title: "Ladder/TieMarkForm",
  component: TieMarkForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    playerId: "00000000-0000-4000-8000-000000000002",
    division: 1,
    names,
    tie: { place: "Down", teamIds: ["t1", "t2", "t3"], mark: null },
  },
} satisfies Meta<typeof TieMarkForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three level for last once every Game is scored: any of them says who goes down. */
export const Unmarked: Story = {
  play: async ({ canvas }) => {
    const group = canvas.getByRole("group", { name: "Who goes down from Division 1?" });
    await expect(group).toHaveTextContent("Bob Hart, Cat Shaw and Dan Moss are level on games.");
    await expect(canvas.getAllByRole("radio")).toHaveLength(3);
    await expect(canvas.getByRole("button", { name: "Save" })).toBeVisible();
  },
};

/** Marked: who said it, the choice ticked, and any of them can change it. */
export const Marked: Story = {
  args: { tie: { place: "Up", teamIds: ["t1", "t2"], mark: { teamId: "t2", markedBy: "Bob Hart", markedAt: "2026-11-26T20:00:00Z" } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radio", { name: "Cat Shaw" })).toBeChecked();
    await expect(canvas.getByText(/^Bob Hart said/)).toHaveTextContent("Bob Hart said Cat Shaw goes up.");
    await expect(canvas.getByRole("button", { name: "Change" })).toBeVisible();
  },
};

/**
 * A middle Division where all four are level: Bob is marked to go up, so the
 * question of who goes down doesn't offer him.
 */
export const OtherWayMarked: Story = {
  args: { tie: { place: "Down", teamIds: ["t1", "t2", "t3"], mark: null }, otherWay: "t1" },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("radio")).toHaveLength(2);
    await expect(canvas.queryByRole("radio", { name: "Bob Hart" })).toBeNull();
  },
};

/*
 * The real `markTie` (ADR-0042), with the API's reply scripted, for Teams with ids the API could have issued. The
 * Player saying it is one the login holds. It lands where it was said, the ladder or a Game's Match screen, which are
 * snapshotted from e2e, so these render what those pages say, and take no snapshot.
 */
const LEAGUE = "00000000-0000-4000-8000-000000000001";
const BOB = "00000000-0000-4000-8000-000000000002";
const CAT = "00000000-0000-4000-8000-000000000003";
const GAME = "00000000-0000-4000-8000-000000000009";
const MARK = "PUT /leagues/{leagueId}/players/{playerId}/tie-marks";

/** The login holds Bob, who's level with Cat for who goes down. */
const signedInAsBob = (reply: { status: number; body?: unknown }) => () =>
  scriptApi({
    "GET /auth/me": {
      status: 200,
      body: { userId: "u1", email: "bob@example.test", admin: false, manages: false, managesClub: false, managesSocials: false },
    },
    "GET /players": { status: 200, body: { players: [{ id: BOB, name: "Bob Hart", gender: null, clubs: [] }] } },
    [MARK]: reply,
  });

const level = {
  leagueId: LEAGUE,
  playerId: BOB,
  names: { [BOB]: "Bob Hart", [CAT]: "Cat Shaw" },
  tie: { place: "Down" as const, teamIds: [BOB, CAT], mark: null },
};

/** Where the action landed, as the ladder or the Match screen reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const notice =
    typeof landed === "string" ? tieNotices.read(Object.fromEntries(new URL(landed, "http://localhost").searchParams)) : undefined;
  return notice ? <ErrorState {...notice.words} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <TieMarkForm {...args} />
  </div>
);

/** Cat goes down, said from a Game: the whole app refreshes, and the Match screen shows the tie as marked. */
export const TieMarked: Story = {
  args: { ...level, gameId: GAME },
  parameters: { chromatic: { disableSnapshot: true } },
  render: landing,
  beforeEach: signedInAsBob({ status: 204 }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Cat Shaw" }));
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/games/${GAME}`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/leagues/{leagueId}/players/{playerId}/tie-marks", {
      params: { path: { leagueId: LEAGUE, playerId: BOB } },
      body: { division: 1, place: "Down", teamId: CAT },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Refused, said from the ladder: back to it, unrefreshed, saying why. */
const tieRefused = (reply: { status: number; body?: unknown }, notice: string, says: RegExp): Story => ({
  args: level,
  parameters: { chromatic: { disableSnapshot: true } },
  render: landing,
  beforeEach: signedInAsBob(reply),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Cat Shaw" }));
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`/leagues/${LEAGUE}?notice=tie.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** Not one of those level, or one marked to go the other way since. */
export const TieRefused = tieRefused(
  { status: 400, body: { errors: { teamId: ["Bob Hart is marked to go up."] } } },
  "invalid",
  /^That didn't savePick one of the players who are level, and not one already going the other way\.$/,
);

/** A Score changed, so there's no tie to mark now. */
export const TieChanged = tieRefused(
  { status: 409, body: { type: "no-tie-to-mark" } },
  "changed",
  /^That didn't saveThings moved while you were picking: the tie changed, or the Stage closed\./,
);

/** The Stage closed, so Bob isn't in that Division now (a 403): things moved, as for a changed Score. */
export const NotInTheDivisionNow = tieRefused(
  { status: 403, body: { type: "not-in-division" } },
  "changed",
  /^That didn't saveThings moved while you were picking: the tie changed, or the Stage closed\./,
);

/** Nobody picked (the browser asks first, so called as a form changed by hand would): nothing is sent, and it asks. */
export const PickWhoGoes: Story = {
  args: level,
  parameters: { chromatic: { disableSnapshot: true } },
  beforeEach: signedInAsBob({ status: 204 }),
  play: async () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ leagueId: LEAGUE, playerId: BOB, division: "1", place: "Down" })) form.set(name, value);
    await expect(markTie(form)).rejects.toThrow();
    const landed = `/leagues/${LEAGUE}?notice=tie.pick`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalledWith("PUT", expect.anything(), expect.anything());
    await expect(tieNotices.read(Object.fromEntries(new URL(landed, "http://localhost").searchParams))?.words).toEqual({
      title: "That didn't save",
      description: "Pick who goes, then save again.",
    });
  },
};
