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

/** Off, as every club starts: draws read the ratings its managers give, and the one from results waits beside them. */
export const Off: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Ratings" })).toBeVisible();
    await expect(canvas.getByText(/use the ratings you give members/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Use ratings from results" })).toBeVisible();
  },
};

/** On: draws read the ratings from results, and guests come with a level. */
export const On: Story = {
  args: { usesWorkedOutRating: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/use the ratings we work out from results each night/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Use the ratings you give" })).toBeVisible();
  },
};

/*
 * The real `setClubRatingSwitch` (ADR-0042), with the API's reply scripted. The Club's page shows the switch as it is
 * now once it refreshes, and is snapshotted from e2e, so these take no snapshot.
 */
const switched = (usesWorkedOutRating: boolean, button: string): Story => ({
  args: { usesWorkedOutRating: !usesWorkedOutRating },
  parameters: { chromatic: { disableSnapshot: true } },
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

/** Switched on: only the Club's page refreshes. */
export const SwitchedOn = switched(true, "Use ratings from results");

/** Switched back off. */
export const SwitchedOff = switched(false, "Use the ratings you give");
