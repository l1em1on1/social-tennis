import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { SocialNotice } from "@/app/(app)/manage/socials/[socialId]/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialManagers } from "./social-managers";

const JO = { userId: "00000000-0000-4000-8000-0000000000a6", name: "Jo Bennett", email: "jo.bennett@example.com" };
const NIA = { userId: "00000000-0000-4000-8000-0000000000a9", names: ["Nia Brooks"], email: "nia.brooks@example.com" };
const MANAGER = "00000000-0000-4000-8000-0000000000a1";

const meta = {
  title: "Socials/SocialManagers",
  component: SocialManagers,
  args: {
    social: {
      id: "00000000-0000-4000-8000-000000000051",
      name: "Thursday Club Night",
      clubName: "Riverside Tennis Club",
      ended: false,
      managers: [JO],
      runsClub: true,
    },
    couldRun: [NIA],
    viewerId: MANAGER,
  },
} satisfies Meta<typeof SocialManagers>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's manager: who runs it, with emails, each taken off it behind a sheet that asks first, and given to another Social manager. */
export const ClubManager: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Managers of Thursday Club Night" })).toHaveTextContent("jo.bennett@example.com");
    await expect(canvas.getByRole("button", { name: "Remove Jo Bennett as a manager of Thursday Club Night" })).toBeVisible();
    await expect(canvas.getByRole("option", { name: "Nia Brooks (nia.brooks@example.com)" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Give them the social" })).toBeVisible();
  },
};

/** No Social managers to give it to yet: the Club's manager makes one on Manage first. */
export const NoneToGive: Story = {
  args: {
    social: {
      id: "00000000-0000-4000-8000-000000000051",
      name: "Thursday Club Night",
      clubName: "Riverside Tennis Club",
      ended: false,
      managers: [],
      runsClub: true,
    },
    couldRun: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Run by the club's managers.")).toBeVisible();
    await expect(canvas.getByText(/has no social managers to give it to/)).toBeVisible();
  },
};

/**
 * One of its own Social managers: who else runs it by name only, given to another Social manager for when they're
 * away, and taken from the others, never from themselves.
 */
export const SocialManager: Story = {
  args: {
    social: {
      id: "00000000-0000-4000-8000-000000000051",
      name: "Thursday Club Night",
      clubName: "Riverside Tennis Club",
      ended: false,
      managers: [
        { ...JO, email: null },
        { userId: "00000000-0000-4000-8000-0000000000b2", name: "Sam Okafor", email: null },
      ],
      runsClub: false,
    },
    couldRun: [{ ...NIA, email: null }],
    viewerId: JO.userId,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Those who run this social, beside the club's managers.")).toBeVisible();
    await expect(canvas.queryByText("jo.bennett@example.com")).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Remove Jo Bennett as a manager of Thursday Club Night" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Remove Sam Okafor as a manager of Thursday Club Night" })).toBeVisible();
    await expect(canvas.getByRole("option", { name: "Nia Brooks" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Give them the social" })).toBeVisible();
  },
};

/*
 * The real `assignSocialManager` and `unassignSocialManager` (ADR-0042), with the API's reply scripted. They land on
 * the Social's page, which is snapshotted from e2e, so these render what it says above its cards, for who's reading
 * it, and take no snapshot.
 */
const PAGE = `/manage/socials/${meta.args.social.id}`;
const GIVE = "PUT /socials/{socialId}/managers/{userId}";
const TAKE_BACK = "DELETE /socials/{socialId}/managers/{userId}";
const noSnapshot = { chromatic: { disableSnapshot: true } };

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** Where the action landed, as the Social's page reads the redirect's query. */
function Landed({ runsClub }: { runsClub: boolean }) {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <SocialNotice
        query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)}
        social={{
          name: "Thursday Club Night",
          weekday: "Thursday",
          firstDate: "2026-11-26",
          endedAt: null,
          runsClub,
          invitationOnly: false,
        }}
      />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed runsClub={args.social.runsClub} />
    <SocialManagers {...args} />
  </div>
);

async function giveNia({ canvas, userEvent }: Play) {
  await userEvent.selectOptions(canvas.getByLabelText("Give this social to"), NIA.userId);
  await userEvent.click(canvas.getByRole("button", { name: "Give them the social" }));
}

/** Given: the whole app refreshes, and the page lists Nia, without any message from before. */
export const Given: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [GIVE]: { status: 204 } }),
  play: async (context) => {
    await giveNia(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(PAGE);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/managers/{userId}", {
      params: { path: { socialId: meta.args.social.id, userId: NIA.userId } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Whoever gave it doesn't run it any more (a 403): a lost race, as if it went through, and the page isn't theirs now. */
export const NotTheirsToGive: Story = {
  args: SocialManager.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [GIVE]: { status: 403 } }),
  play: async (context) => {
    await giveNia(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(PAGE);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Refused: back to the Social's page, unrefreshed, saying why. */
async function refusedOn({ canvas }: Play, notice: string, says: RegExp) {
  await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
  await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=managers.${notice}`);
  await expect(revalidatePath).not.toHaveBeenCalled();
}

/** Nia isn't a Social manager any more: a Club's manager reads where to make her one again. */
export const NoLongerASocialManager: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [GIVE]: { status: 409, body: { type: "not-a-social-manager" } } }),
  play: async (context) => {
    await giveNia(context);
    await refusedOn(
      context,
      "not-a-social-manager",
      /^That didn't saveThey aren't a social manager here any more\. Make them one again on Manage, then give them the social\.$/,
    );
  },
};

/** The same to one of its own managers, who can't make anyone one: only a manager of the Club can. */
export const NoLongerASocialManagerToItsOwn: Story = {
  args: SocialManager.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [GIVE]: { status: 409, body: { type: "not-a-social-manager" } } }),
  play: async (context) => {
    await giveNia(context);
    await refusedOn(
      context,
      "not-a-social-manager",
      /^That didn't saveThey aren't a social manager here any more\. Only a manager of the club can make them one again\.$/,
    );
  },
};

/** Taking it back refused by a type the page has no words for: things moved. */
export const ManagersChanged: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [TAKE_BACK]: { status: 409, body: { type: "something-new" } } }),
  play: async (context) => {
    await context.userEvent.click(context.canvas.getByRole("button", { name: "Remove Jo Bennett as a manager of Thursday Club Night" }));
    await context.userEvent.click(context.canvas.getByRole("button", { name: "Remove as a manager" }));
    await refusedOn(context, "changed", /^That didn't saveThings moved while you were looking\. Have a look and try again\.$/);
  },
};
