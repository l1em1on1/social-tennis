import { listAddWords } from "@/words/social-list-planner";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { listNotices } from "@/words/social-week-notices";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { addPlayerToSocialList } from "@/lib/actions/socials";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { SocialListAdd } from "./social-list-add";

const meta = {
  title: "Socials/SocialListAdd",
  component: SocialListAdd,
  args: {
    socialId: "00000000-0000-4000-8000-000000000051",
    date: "2026-11-26",
    clubName: "Riverside Tennis Club",
    invitationOnly: false,
    addable: [
      { playerId: "00000000-0000-4000-8000-0000000000b2", name: "Sam Morgan", email: "alex.morgan@example.com" },
      { playerId: "00000000-0000-4000-8000-0000000000b9", name: "Tom Okafor", email: "tom.okafor@example.com" },
    ],
  },
} satisfies Meta<typeof SocialListAdd>;
export default meta;
type Story = StoryObj<typeof meta>;
type Context = Parameters<NonNullable<Story["play"]>>[0];

async function openSheet({ canvas, canvasElement, userEvent }: Context): Promise<ReturnType<typeof within>> {
  await userEvent.click(canvas.getByRole("button", { name: listAddWords.trigger }));
  return within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: listAddWords.title }));
}

export const MembersAndGuests: Story = {
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.getByRole("option", { name: "Sam Morgan (alex.morgan@example.com)" })).toBeInTheDocument();
    await expect(sheet.getByLabelText(listAddWords.member)).toHaveAccessibleDescription(
      /even if the social isn't for their level or gender/,
    );
    await context.userEvent.type(sheet.getByLabelText(listAddWords.guest), "Pat Visitor");
    await expect(sheet.queryByLabelText(/rating/i)).toBeNull();
    const level = sheet.getByLabelText(listAddWords.level);
    await expect(level).not.toBeRequired();
    await expect(level).toHaveValue("");
    await expect(level).toHaveAccessibleDescription(/Not sure\? They count as level 1\./);
    await expect(
      within(level)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Not sure", "1", "2", "3", "4", "5"]);
    await expect(sheet.getByRole("button", { name: listAddWords.submitGuest })).toBeVisible();
  },
};

export const InvitationOnly: Story = {
  args: { invitationOnly: true },
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.getByLabelText(listAddWords.member)).toHaveAccessibleDescription(listAddWords.invitedHint);
  },
};

export const EveryoneIn: Story = {
  args: { addable: [] },
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.getByText(listAddWords.everyone("Riverside Tennis Club"))).toBeVisible();
    await expect(sheet.queryByLabelText(listAddWords.member)).toBeNull();
  },
};

const { socialId, date } = meta.args;
const [SAM] = meta.args.addable;
const PAGE = `/manage/socials/${socialId}/weeks/${date}`;
const ADD = "PUT /socials/{socialId}/sessions/{date}/list/players/{playerId}";
const ADD_GUEST = "POST /socials/{socialId}/sessions/{date}/list/guests";
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={queryOf(landed)} ins={[SAM]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialListAdd {...args} />
  </div>
);

async function addSam(context: Context): Promise<void> {
  const sheet = await openSheet(context);
  await context.userEvent.selectOptions(sheet.getByLabelText(listAddWords.member), SAM.playerId);
  await context.userEvent.click(sheet.getByRole("button", { name: listAddWords.submit }));
}

async function addPat(context: Context): Promise<void> {
  const sheet = await openSheet(context);
  await context.userEvent.type(sheet.getByLabelText(listAddWords.guest), "Pat Visitor");
  await context.userEvent.selectOptions(sheet.getByLabelText(listAddWords.level), "3");
  await context.userEvent.click(sheet.getByRole("button", { name: listAddWords.submitGuest }));
}

export const MemberAdded: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 204 } }),
  play: async (context) => {
    await addSam(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Sam Morgan is on the list, at the end\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${SAM.playerId}&notice=list.added`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: SAM.playerId } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const GuestAdded: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD_GUEST]: { status: 201, body: { id: "00000000-0000-4000-8000-000000000601" } } }),
  play: async (context) => {
    await addPat(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Pat Visitor is on the list, at the end\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?name=Pat%20Visitor&notice=list.guest-added`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/list/guests", {
      params: { path: { socialId, date } },
      body: { name: "Pat Visitor", level: 3 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const MemberGone: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 404 } }),
  play: async (context) => {
    await addSam(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${SAM.playerId}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

const addRefused = (add: (context: Context) => Promise<void>, script: ApiScript, notice: string, says: string): Story => ({
  render: landing,
  beforeEach: () => scriptApi(script),
  play: async (context) => {
    await add(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=list.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const GuestRefused = addRefused(
  addPat,
  { [ADD_GUEST]: { status: 400, body: { errors: { name: ["Give the guest a name."] } } } },
  "guest",
  refusalText(listNotices.words.refused.guest),
);

export const AddRefused = addRefused(
  addSam,
  { [ADD]: { status: 409, body: { type: "session-off" } } },
  "session-off",
  refusalText(listNotices.words.refused["session-off"]),
);

export const AddChanged = addRefused(
  addSam,
  { [ADD]: { status: 409, body: { type: "something-new" } } },
  "changed",
  refusalText(listNotices.words.refused.changed),
);

export const NobodyPicked: Story = {
  play: async () => {
    const form = new FormData();
    form.set("socialId", socialId);
    form.set("date", date);
    await expect(addPlayerToSocialList(form)).rejects.toThrow();
    const landed = `${PAGE}?notice=list.pick`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(listNotices.read(queryOf(landed))?.words).toEqual(listNotices.words.refused.pick);
  },
};
