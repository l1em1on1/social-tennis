import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import type { PlayerSummary } from "@/lib/viewer";
import { profileWords as words } from "@/words/profiles";
import { ProfilePlayers } from "./profile-players";

const RIVERSIDE = { id: "00000000-0000-4000-8000-0000000000c1", name: "Riverside Tennis Club", approved: true, level: 3 };
const HILLSIDE = { id: "00000000-0000-4000-8000-0000000000c2", name: "Hillside Social Tennis", approved: false, level: null };
const ALEX: PlayerSummary = {
  id: "00000000-0000-4000-8000-0000000000a1",
  name: "Alex Morgan",
  gender: "Female",
  clubs: [RIVERSIDE, HILLSIDE],
};
const SAM: PlayerSummary = { id: "00000000-0000-4000-8000-0000000000a2", name: "Sam Morgan", gender: null, clubs: [] };
const MEMBERSHIP = "/players/{playerId}/clubs/{clubId}";

const meta = {
  title: "Profiles/ProfilePlayers",
  component: ProfilePlayers,
  args: { players: [ALEX, SAM], actingId: ALEX.id },
} satisfies Meta<typeof ProfilePlayers>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TwoPlayers: Story = {
  play: async ({ canvas }) => {
    const clubs = within(canvas.getByRole("list", { name: words.clubs.label(ALEX.name) }));
    await expect(clubs.getByText(`${words.clubs.memberOf(RIVERSIDE.name)} · ${words.clubs.level(3)}`)).toBeVisible();
    await expect(clubs.getByText(words.clubs.waitingFor(HILLSIDE.name))).toBeVisible();
    await expect(canvas.getByText(words.players.noGender)).toBeVisible();
    await expect(canvas.getByText(words.clubs.none)).toBeVisible();
    await expect(canvas.getAllByText(words.players.acting)).toHaveLength(1);
    await expect(canvas.queryByRole("button", { name: words.players.playAs("Alex") })).toBeNull();
    await expect(canvas.getByRole("button", { name: words.players.playAs("Sam") })).toBeVisible();
  },
};

export const NobodyYet: Story = {
  args: { players: [], actingId: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.players.none.title)).toBeVisible();
    await expect(canvas.getByRole("button", { name: words.players.add.yourself })).toBeVisible();
  },
};

export const RequestCancelled: Story = {
  // The action looks up whose Player it is.
  beforeEach: () =>
    scriptApi({
      "GET /auth/me": {
        status: 200,
        body: { userId: "u1", email: "alex@example.com", admin: false, manages: false, managesClub: false, managesSocials: false },
      },
      "GET /players": { status: 200, body: { players: [ALEX, SAM] } },
      [`DELETE ${MEMBERSHIP}`]: { status: 204 },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.clubs.cancel.label(HILLSIDE.name) }));
    await waitFor(() =>
      expect(apiCall).toHaveBeenCalledWith("DELETE", MEMBERSHIP, {
        params: { path: { playerId: ALEX.id, clubId: HILLSIDE.id } },
      }),
    );
  },
};
