import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { ManageNotice } from "@/app/(app)/manage/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { LevelRatingForm } from "./level-rating-form";

const meta = {
  title: "Forms/LevelRatingForm",
  component: LevelRatingForm,
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b1",
      name: "Alex Morgan",
      level: 3,
      rating: 12,
    },
  },
} satisfies Meta<typeof LevelRatingForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club manager's sheet on Manage (#15): the member's Level in this Club (#340) and Rating as they are, each saying what it's for. */
export const Given: Story = {
  play: async ({ canvas, userEvent }) => {
    const level = canvas.getByLabelText("Level");
    await expect(level).toHaveValue("3");
    await expect(canvas.getByText(/5 is the strongest/)).toBeVisible();
    const rating = canvas.getByLabelText("Rating");
    await expect(rating).toHaveValue(12);
    await userEvent.selectOptions(level, "5");
    await userEvent.clear(rating);
    await userEvent.type(rating, "40");
    await expect(rating).toHaveValue(40);
    await expect(canvas.getByRole("button", { name: "Save Alex Morgan's level and rating" })).toBeEnabled();
  },
};

/** Someone new: no Level yet, and the Rating everyone starts at. */
export const NotGivenYet: Story = {
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b2",
      name: "Sam Lee",
      level: null,
      rating: 1,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Level")).toHaveValue("");
    await expect(canvas.getByLabelText("Rating")).toHaveValue(1);
  },
};

/*
 * The real `setLevelAndRating` (#288, ADR-0042), with the API's replies scripted: the Level and the Rating each have
 * their own route, the Rating sent only once the Level is saved. Where it lands is Manage's to show, so a story renders
 * what Manage reads from the query it's sent back with (`ManageNotice`). Manage is snapshotted from e2e, so these
 * take no snapshot.
 */
const LEVEL = "PUT /clubs/{clubId}/members/{playerId}/level";
const RATING = "PUT /players/{playerId}/rating";
const noSnapshot = { chromatic: { disableSnapshot: true } };

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** Where the action landed, as Manage shows it: the redirect, pushed to the router, read by Manage's own notice. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <ManageNotice query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <LevelRatingForm {...args} />
  </div>
);

type Play = Parameters<NonNullable<Story["play"]>>[0];

const save = ({ canvas, userEvent }: Play) => userEvent.click(canvas.getByRole("button", { name: "Save Alex Morgan's level and rating" }));

/** Both saved: the Level, then the Rating, only Manage refreshed, and it says so by name. */
export const Saved: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 }, [RATING]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent, args } = context;
    await userEvent.selectOptions(canvas.getByLabelText("Level"), "5");
    await save(context);
    await expect(await canvas.findByRole("status")).toHaveTextContent("Got it! Alex Morgan's level and rating are saved.");
    await expect(redirect).toHaveBeenCalledWith("/manage?name=Alex%20Morgan&notice=level-and-rating.saved");
    const { clubId, playerId } = args.member;
    await expect(mocked(apiCall).mock.calls).toEqual([
      ["PUT", "/clubs/{clubId}/members/{playerId}/level", { params: { path: { clubId, playerId } }, body: { level: 5 } }],
      ["PUT", "/players/{playerId}/rating", { params: { path: { playerId } }, body: { rating: 12 } }],
    ]);
    await expect(revalidatePath).toHaveBeenCalledWith("/manage");
    await expect(revalidatePath).not.toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the Level: Manage says what it takes, the Rating isn't sent, and nothing refreshes. */
export const Refused: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 400, body: { errors: { Level: ["The level is 1 to 5."] } } } }),
  play: async (context) => {
    const { canvas } = context;
    await save(context);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^That didn't savePick a level from the list, and give a rating that's a whole number from 1 to 10,000\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith("/manage?notice=level-and-rating.invalid");
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They left the club while the sheet was open: nothing saved, the Rating isn't sent, and Manage says why. */
export const LeftTheClub: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 404 } }),
  play: async (context) => {
    const { canvas } = context;
    await save(context);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "They're not in the club any more, so there's no level or rating to give them.",
    );
    await expect(redirect).toHaveBeenCalledWith("/manage?notice=level-and-rating.gone");
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They left between the two: the Level saved, so Manage refreshed, and it says why the Rating didn't. */
export const LeftBeforeTheRating: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 }, [RATING]: { status: 404 } }),
  play: async (context) => {
    await save(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/manage?notice=level-and-rating.gone"));
    await expect(revalidatePath).toHaveBeenCalledOnce();
    await expect(revalidatePath).toHaveBeenCalledWith("/manage");
  },
};
