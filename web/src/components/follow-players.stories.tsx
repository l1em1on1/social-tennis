import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { followSocial } from "@/lib/actions/follows";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { followWords as words } from "@/words/follow";
import { ALEX, SAM } from "./coaching-story-data";
import { FollowPlayers } from "./follow-players";

const SOCIAL_ID = "0197a000-0000-7000-8000-000000000001";
const FOLLOW = "/socials/{socialId}/followers/{playerId}";
const alex = { playerId: ALEX.id, name: ALEX.name, following: false };

const meta = {
  title: "Socials/FollowPlayers",
  component: FollowPlayers,
  args: { players: [alex], named: false, hint: words.hint.social, fields: { socialId: SOCIAL_ID }, action: followSocial },
  beforeEach: () => scriptApi({ [`PUT ${FOLLOW}`]: { status: 204 } }),
} satisfies Meta<typeof FollowPlayers>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Follow: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.follow }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`/socials/${SOCIAL_ID}`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", FOLLOW, {
      params: { path: { socialId: SOCIAL_ID, playerId: ALEX.id } },
      body: { following: true },
    });
  },
};

export const EachOfTwoPlayers: Story = {
  args: {
    players: [
      { ...alex, following: true },
      { playerId: SAM.id, name: SAM.name, following: false },
    ],
    named: true,
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("button", { name: `${words.follow}${words.forPlayer(SAM.name)}` })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: `${words.unfollow}${words.forPlayer(ALEX.name)}` }));
    await waitFor(() =>
      expect(apiCall).toHaveBeenCalledWith("PUT", FOLLOW, {
        params: { path: { socialId: SOCIAL_ID, playerId: ALEX.id } },
        body: { following: false },
      }),
    );
  },
};
