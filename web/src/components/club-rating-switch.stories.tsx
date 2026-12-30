import { manageWords } from "@/words/manage";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { scriptApi, apiCall } from "@/lib/api/__mocks__/scripted";
import { ClubRatingSwitch } from "./club-rating-switch";

const CLUB = "00000000-0000-4000-8000-0000000000c1";
const SWITCH = "PUT /clubs/{clubId}/rating-switch";

const meta = {
  title: "Manage/ClubRatingSwitch",
  component: ClubRatingSwitch,
  args: { clubId: CLUB, usesWorkedOutRating: false },
} satisfies Meta<typeof ClubRatingSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: manageWords.ratings })).toBeVisible();
    await expect(canvas.getByText(manageWords.levelsHint)).toBeVisible();
    await expect(canvas.getByRole("button", { name: manageWords.results })).toBeVisible();
  },
};

export const On: Story = {
  args: { usesWorkedOutRating: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(manageWords.resultsHint)).toBeVisible();
    await expect(canvas.getByRole("button", { name: manageWords.levels })).toBeVisible();
  },
};

const switched = (usesWorkedOutRating: boolean, button: string): Story => ({
  args: { usesWorkedOutRating: !usesWorkedOutRating },
  beforeEach: () => scriptApi({ [SWITCH]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: button }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(`/manage/clubs/${CLUB}`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/rating-switch", {
      params: { path: { clubId: CLUB } },
      body: { usesWorkedOutRating },
    });
    await expect(redirect).not.toHaveBeenCalled();
  },
});

export const SwitchedOn = switched(true, manageWords.results);

export const SwitchedOff = switched(false, manageWords.levels);
