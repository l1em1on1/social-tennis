import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import type { PlayerSummary, Viewer } from "@/lib/viewer";
import { PlayerSwitcher } from "./player-switcher";

const pat: PlayerSummary = { id: "p1", name: "Pat Parent", gender: "Female", clubs: [] };
const alex: PlayerSummary = { id: "p2", name: "Alex Junior", gender: "Male", clubs: [] };
const sam: PlayerSummary = { id: "p3", name: "Sam Junior", gender: null, clubs: [] };

/** A login holding these Players, playing as one of them. */
const viewer = (players: PlayerSummary[], acting: PlayerSummary): Viewer => ({
  userId: "u1",
  email: "pat@example.com",
  admin: false,
  manages: false,
  managesSocials: false,
  managesClub: false,
  players,
  actingPlayer: acting,
});

const meta = {
  title: "Shell/PlayerSwitcher",
  component: PlayerSwitcher,
  args: { viewer: viewer([pat, alex, sam], alex) },
  decorators: [
    (Story) => (
      // On the header's court, where the app shows it: its colours are the court's.
      <div className="flex justify-end bg-court p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlayerSwitcher>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One Player: who you are playing as, with nothing to switch. */
export const OnePlayer: Story = { args: { viewer: viewer([pat], pat) } };

/** Several Players held by one login: a parent and their children. */
export const SeveralPlayers: Story = {};

/** Two of the login's Players share a first name: all of it shows. */
export const SharedFirstName: Story = {
  args: { viewer: viewer([alex, { ...sam, name: "Alex Parent" }], alex) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: /Playing as Alex Junior/ })).toBeVisible();
  },
};

export const SwitchOpen: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Playing as Alex/ }));
  },
};
