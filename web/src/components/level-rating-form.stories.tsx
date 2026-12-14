import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { MembersNotice } from "@/app/(app)/manage/clubs/[clubId]/members/notices";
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
      workedOutRating: 1_842,
    },
    view: "level=3",
  },
} satisfies Meta<typeof LevelRatingForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A Club manager's sheet on its Members page: the member's Level and Rating in this Club as they are, each saying what
 * it's for, and beside them the Rating worked out from results, to read.
 */
export const Given: Story = {
  play: async ({ canvas, userEvent }) => {
    const level = canvas.getByLabelText("Level");
    await expect(level).toHaveValue("3");
    await expect(canvas.getByText(/5 is the strongest/)).toBeVisible();
    const rating = canvas.getByLabelText("Rating");
    await expect(rating).toHaveValue(12);
    await expect(canvas.getByRole("term")).toHaveTextContent("Rating from results");
    await expect(canvas.getAllByRole("definition")[0]).toHaveTextContent(/^1,842$/);
    await expect(canvas.getByText(/each night from their games/)).toBeVisible();
    await userEvent.selectOptions(level, "5");
    await userEvent.clear(rating);
    await userEvent.type(rating, "40");
    await expect(rating).toHaveValue(40);
    await expect(canvas.getByRole("button", { name: "Save Alex Morgan's level and rating" })).toBeEnabled();
  },
};

/** Someone new: no Level yet, the Rating everyone starts at, and none worked out from results until the next night. */
export const NotGivenYet: Story = {
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b2",
      name: "Sam Lee",
      level: null,
      rating: 1,
      workedOutRating: null,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Level")).toHaveValue("");
    await expect(canvas.getByLabelText("Rating")).toHaveValue(1);
    await expect(canvas.getAllByRole("definition")[0]).toHaveTextContent(/^Not worked out yet$/);
  },
};

/*
 * The real `setLevelAndRating` (ADR-0042), with the API's replies scripted: the Level and the Rating each have their
 * own route, the Rating sent only once the Level is saved. Where it lands is the Members page's to show, so a story
 * renders what that page reads from the query it's sent back with (`MembersNotice`). The page is snapshotted from
 * e2e, so these take no snapshot.
 */
const LEVEL = "PUT /clubs/{clubId}/members/{playerId}/level";
const RATING = "PUT /clubs/{clubId}/members/{playerId}/rating";
const noSnapshot = { chromatic: { disableSnapshot: true } };

const MEMBERS = "/manage/clubs/00000000-0000-4000-8000-0000000000a1/members";

const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** Where the action landed, as the Members page shows it: the redirect, pushed to the router, read by the page's own notice. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <MembersNotice query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <LevelRatingForm {...args} />
  </div>
);

type Play = Parameters<NonNullable<Story["play"]>>[0];

const save = ({ canvas, userEvent }: Play) => userEvent.click(canvas.getByRole("button", { name: "Save Alex Morgan's level and rating" }));

/** Both saved: the Level, then the Rating, only the Members page refreshed, and it says so by name, at the view they were on. */
export const Saved: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 }, [RATING]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent, args } = context;
    await userEvent.selectOptions(canvas.getByLabelText("Level"), "5");
    await save(context);
    await expect(await canvas.findByRole("status")).toHaveTextContent("Got it! Alex Morgan's level and rating are saved.");
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&name=Alex%20Morgan&notice=level-and-rating.saved`);
    const { clubId, playerId } = args.member;
    await expect(mocked(apiCall).mock.calls).toEqual([
      ["PUT", "/clubs/{clubId}/members/{playerId}/level", { params: { path: { clubId, playerId } }, body: { level: 5 } }],
      ["PUT", "/clubs/{clubId}/members/{playerId}/rating", { params: { path: { clubId, playerId } }, body: { rating: 12 } }],
    ]);
    await expect(revalidatePath).toHaveBeenCalledWith(MEMBERS);
    await expect(revalidatePath).not.toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the Level: the page says what it takes, the Rating isn't sent, and nothing refreshes. */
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
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level-and-rating.invalid`);
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They left the club while the sheet was open: nothing saved, the Rating isn't sent, and the page says why. */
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
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level-and-rating.gone`);
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They left between the two: the Level saved, so the page refreshed, and it says why the Rating didn't. */
export const LeftBeforeTheRating: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 }, [RATING]: { status: 404 } }),
  play: async (context) => {
    await save(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level-and-rating.gone`));
    await expect(revalidatePath).toHaveBeenCalledOnce();
    await expect(revalidatePath).toHaveBeenCalledWith(MEMBERS);
  },
};
