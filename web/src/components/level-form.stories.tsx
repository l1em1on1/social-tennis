import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { MembersNotice } from "@/app/(app)/manage/clubs/[clubId]/members/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { LevelForm } from "./level-form";

const meta = {
  title: "Forms/LevelForm",
  component: LevelForm,
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b1",
      name: "Alex Morgan",
      level: 3,
      workedOutRating: 1_842,
    },
    view: "level=3",
  },
} satisfies Meta<typeof LevelForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A Club manager's sheet on its Members page: the member's Level in this Club as it is, saying what it's for, and
 * beside it their Rating worked out from results, to read.
 */
export const Given: Story = {
  play: async ({ canvas, userEvent }) => {
    const level = canvas.getByLabelText("Level");
    await expect(level).toHaveValue("3");
    await expect(canvas.getByText(/5 is the strongest/)).toBeVisible();
    await expect(canvas.queryByRole("spinbutton")).toBeNull();
    await expect(canvas.getByRole("term")).toHaveTextContent("Rating from results");
    await expect(canvas.getAllByRole("definition")[0]).toHaveTextContent(/^1,842$/);
    await expect(
      canvas.getByText(
        /^We work it out each night from their games, starting at their level\. Draws use it once the club switches to it\.$/,
      ),
    ).toBeVisible();
    await userEvent.selectOptions(level, "5");
    await expect(canvas.getByRole("button", { name: "Save Alex Morgan's level" })).toBeEnabled();
  },
};

/** Someone new: no Level yet, and no Rating worked out from results until the next night. */
export const NotGivenYet: Story = {
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b2",
      name: "Sam Lee",
      level: null,
      workedOutRating: null,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Level")).toHaveValue("");
    await expect(canvas.getAllByRole("definition")[0]).toHaveTextContent(/^Not worked out yet$/);
  },
};

/*
 * The real `setLevel` (ADR-0042), with the API's reply scripted. Where it lands is the Members page's to show, so a
 * story renders what that page reads from the query it's sent back with (`MembersNotice`). The page is snapshotted
 * from e2e, so these take no snapshot.
 */
const LEVEL = "PUT /clubs/{clubId}/members/{playerId}/level";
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
    <LevelForm {...args} />
  </div>
);

type Play = Parameters<NonNullable<Story["play"]>>[0];

const save = ({ canvas, userEvent }: Play) => userEvent.click(canvas.getByRole("button", { name: "Save Alex Morgan's level" }));

/** Saved: the Level alone, only the Members page refreshed, and it says so by name, at the view they were on. */
export const Saved: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent, args } = context;
    await userEvent.selectOptions(canvas.getByLabelText("Level"), "5");
    await save(context);
    await expect(await canvas.findByRole("status")).toHaveTextContent("Got it! Alex Morgan's level is saved.");
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&name=Alex%20Morgan&notice=level.saved`);
    const { clubId, playerId } = args.member;
    await expect(mocked(apiCall).mock.calls).toEqual([
      ["PUT", "/clubs/{clubId}/members/{playerId}/level", { params: { path: { clubId, playerId } }, body: { level: 5 } }],
    ]);
    await expect(revalidatePath).toHaveBeenCalledWith(MEMBERS);
    await expect(revalidatePath).not.toHaveBeenCalledWith("/", "layout");
  },
};

/** Taken away: "Not set" sends none. */
export const TakenAway: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent, args } = context;
    await userEvent.selectOptions(canvas.getByLabelText("Level"), "");
    await save(context);
    await expect(await canvas.findByRole("status")).toHaveTextContent("Got it! Alex Morgan's level is saved.");
    const { clubId, playerId } = args.member;
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/members/{playerId}/level", {
      params: { path: { clubId, playerId } },
      body: { level: null },
    });
  },
};

/** The API refused the Level: the page says what it takes, and nothing refreshes. */
export const Refused: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 400, body: { errors: { Level: ["The level is 1 to 5."] } } } }),
  play: async (context) => {
    const { canvas } = context;
    await save(context);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/^That didn't savePick a level from the list\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level.invalid`);
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They left the club while the sheet was open: nothing saved, and the page says why. */
export const LeftTheClub: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 404 } }),
  play: async (context) => {
    const { canvas } = context;
    await save(context);
    await expect(await canvas.findByRole("alert")).toHaveTextContent("They're not in the club any more, so there's no level to give them.");
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level.gone`);
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};
