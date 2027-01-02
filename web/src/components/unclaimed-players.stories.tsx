import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor, within } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { memberWords } from "@/words/members";
import { nameMatchWords } from "@/words/past-upload";
import { UnclaimedPlayers } from "./unclaimed-players";

const CLUB = "00000000-0000-4000-8000-0000000000c1";
const MIKE = "00000000-0000-4000-8000-0000000000d1";
const MICHAEL = "00000000-0000-4000-8000-0000000000b4";
const PAGE = `/manage/clubs/${CLUB}/members`;
const LINK = "POST /clubs/{clubId}/unclaimed-players/{playerId}/link";

const meta = {
  title: "Manage/UnclaimedPlayers",
  component: UnclaimedPlayers,
  args: {
    clubId: CLUB,
    players: [
      { playerId: MIKE, name: "Mike Smith", level: 3, doublesRating: 1_512, singlesRating: null },
      { playerId: "00000000-0000-4000-8000-0000000000d2", name: "Ruth Lane", level: null, doublesRating: null, singlesRating: null },
    ],
    members: [
      { playerId: "00000000-0000-4000-8000-0000000000b2", name: "Alex Morgan", email: "alex.morgan@example.com", level: 3 },
      { playerId: MICHAEL, name: "Michael Smith", email: "michael.smith@example.com", level: 2 },
    ],
  },
} satisfies Meta<typeof UnclaimedPlayers>;
export default meta;
type Story = StoryObj<typeof meta>;

async function linkMike({ canvas, userEvent }: Parameters<NonNullable<Story["play"]>>[0]): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: nameMatchWords.alreadyLabel("Mike Smith") }));
  const sheet = within(await canvas.findByRole("dialog", { name: nameMatchWords.who("Mike Smith") }));
  const member = sheet.getByRole("combobox", { name: nameMatchWords.member });
  await expect(member).toBeRequired();
  await expect(within(within(member).getByRole("group", { name: nameMatchWords.similar })).getByRole("option")).toHaveValue(MICHAEL);
  await userEvent.selectOptions(member, MICHAEL);
  await userEvent.click(sheet.getByRole("button", { name: nameMatchWords.same }));
}

export const Linked: Story = {
  beforeEach: () => scriptApi({ [LINK]: { status: 204 } }),
  play: async (context) => {
    await linkMike(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?name=Mike%20Smith&notice=link.linked`));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/unclaimed-players/{playerId}/link", {
      params: { path: { clubId: CLUB, playerId: MIKE } },
      body: { memberId: MICHAEL },
    });
  },
};

export const LinkRefused: Story = {
  beforeEach: () => scriptApi({ [LINK]: { status: 409, body: { type: "same-player-twice" } } }),
  play: async (context) => {
    await linkMike(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=link.same-player-twice`));
  },
};

export const NoMembersYet: Story = {
  args: { members: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(memberWords.email("Mike Smith"))).toBeVisible();
    await expect(canvas.queryByRole("button", { name: nameMatchWords.alreadyLabel("Mike Smith") })).toBeNull();
  },
};
