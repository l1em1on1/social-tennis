import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { levelWords, levelNotices, saveLevelLabel } from "@/words/members";
import { memberSearchWords } from "@/words/member-search";
import { clubRatingsWords } from "@/words/club-ratings";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { MembersNotice } from "@/app/(app)/manage/clubs/[clubId]/members/notices";
import { queryOf } from "@/lib/__mocks__/landed";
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
      doublesRating: 1_542,
      singlesRating: 1_488,
    },
    view: "level=3",
  },
} satisfies Meta<typeof LevelForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Given: Story = {
  play: async ({ canvas, userEvent }) => {
    const level = canvas.getByLabelText(memberSearchWords.level);
    await expect(level).toHaveValue("3");
    await expect(canvas.getByText(levelWords.hint)).toBeVisible();
    await expect(canvas.queryByRole("spinbutton")).toBeNull();
    await expect(canvas.getAllByRole("term").map((term) => term.textContent)).toEqual([levelWords.doubles, levelWords.singles]);
    await expect(canvas.getAllByRole("definition").map((rating) => rating.textContent)).toEqual(["1,542", "1,488"]);
    await expect(canvas.getByText(levelWords.guide)).toBeVisible();
    await userEvent.selectOptions(level, "5");
    await expect(canvas.getByRole("button", { name: saveLevelLabel("Alex Morgan") })).toBeEnabled();
  },
};

export const NotGivenYet: Story = {
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b2",
      name: "Sam Lee",
      level: null,
      doublesRating: null,
      singlesRating: null,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(memberSearchWords.level)).toHaveValue("");
    for (const rating of canvas.getAllByRole("definition")) await expect(rating).toHaveTextContent(clubRatingsWords.pending);
  },
};

const LEVEL = "PUT /clubs/{clubId}/members/{playerId}/level";
const MEMBERS = "/manage/clubs/00000000-0000-4000-8000-0000000000a1/members";

function Landed(): ReactNode {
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

const save = ({ canvas, userEvent }: Play): Promise<void> =>
  userEvent.click(canvas.getByRole("button", { name: saveLevelLabel("Alex Morgan") }));

export const Saved: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent, args } = context;
    await userEvent.selectOptions(canvas.getByLabelText(memberSearchWords.level), "5");
    await save(context);
    await expect(await canvas.findByRole("status")).toHaveTextContent("Alex Morgan");
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&name=Alex%20Morgan&notice=level.saved`);
    const { clubId, playerId } = args.member;
    await expect(mocked(apiCall).mock.calls).toEqual([
      ["PUT", "/clubs/{clubId}/members/{playerId}/level", { params: { path: { clubId, playerId } }, body: { level: 5 } }],
    ]);
    await expect(revalidatePath).toHaveBeenCalledWith(MEMBERS);
    await expect(revalidatePath).not.toHaveBeenCalledWith("/", "layout");
  },
};

export const TakenAway: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent, args } = context;
    await userEvent.selectOptions(canvas.getByLabelText(memberSearchWords.level), "");
    await save(context);
    await expect(await canvas.findByRole("status")).toHaveTextContent("Alex Morgan");
    const { clubId, playerId } = args.member;
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/members/{playerId}/level", {
      params: { path: { clubId, playerId } },
      body: { level: null },
    });
  },
};

export const Refused: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 400, body: { errors: { Level: ["The level is 1 to 5."] } } } }),
  play: async (context) => {
    const { canvas } = context;
    await save(context);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      levelNotices.words.refused.invalid.title + levelNotices.words.refused.invalid.description,
    );
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level.invalid`);
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const LeftTheClub: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [LEVEL]: { status: 404 } }),
  play: async (context) => {
    const { canvas } = context;
    await save(context);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(levelNotices.words.refused.gone.description);
    await expect(redirect).toHaveBeenCalledWith(`${MEMBERS}?level=3&notice=level.gone`);
    await expect(apiCall).toHaveBeenCalledOnce();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};
