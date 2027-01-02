import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { challengeWords } from "@/words/challenges";
import { ClubChallenges } from "./club-challenges";

const words = challengeWords.manage;
const CLUB = "00000000-0000-4000-8000-0000000000c1";

const meta = {
  title: "Manage/ClubChallenges",
  component: ClubChallenges,
  args: { clubId: CLUB, letsThemCount: false },
} satisfies Meta<typeof ClubChallenges>;
export default meta;
type Story = StoryObj<typeof meta>;

const switched = (letsChallengesCount: boolean): Story => ({
  args: { letsThemCount: !letsChallengesCount },
  beforeEach: () => scriptApi({ "PUT /clubs/{clubId}/challenge-switch": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(letsChallengesCount ? words.off : words.on)).toBeVisible();
    await expect(canvas.getByRole("link", { name: words.results })).toHaveAttribute("href", `/manage/clubs/${CLUB}/challenges`);
    await userEvent.click(canvas.getByRole("button", { name: letsChallengesCount ? words.switchOn : words.switchOff }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(`/manage/clubs/${CLUB}`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/challenge-switch", {
      params: { path: { clubId: CLUB } },
      body: { letsChallengesCount },
    });
  },
});

export const SwitchedOn = switched(true);

export const SwitchedOff = switched(false);
