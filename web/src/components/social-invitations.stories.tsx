import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { SocialNotice } from "@/app/(app)/manage/socials/[socialId]/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialInvitations } from "./social-invitations";

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";
const ALEX = { playerId: "00000000-0000-4000-8000-0000000000c1", name: "Alex Carter", email: "alex.carter@example.com", invited: true };
const JO = { playerId: "00000000-0000-4000-8000-0000000000c2", name: "Jo Bennett", email: "jo.bennett@example.com", invited: false };
const SAM = { playerId: "00000000-0000-4000-8000-0000000000c3", name: "Sam Okafor", email: "sam.okafor@example.com", invited: true };

const SOCIAL = {
  id: SOCIAL_ID,
  name: "Thursday Club Night",
  clubName: "Riverside Tennis Club",
  ended: false,
  invitationOnly: true,
};

const meta = {
  title: "Socials/SocialInvitations",
  component: SocialInvitations,
  args: { social: SOCIAL, players: [ALEX, JO, SAM] },
} satisfies Meta<typeof SocialInvitations>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's manager: who's invited, with emails, each taken off behind a sheet that asks first, and the others to invite. */
export const ClubManager: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Invited (2)" })).toBeVisible();
    await expect(canvas.getByRole("list", { name: "Invited to Thursday Club Night" })).toHaveTextContent("alex.carter@example.com");
    await expect(canvas.getByRole("button", { name: "Remove Sam Okafor from the invitations" })).toBeVisible();
    await expect(canvas.getByRole("option", { name: "Jo Bennett (jo.bennett@example.com)" })).toBeInTheDocument();
    await expect(canvas.queryByRole("option", { name: /Alex Carter/ })).toBeNull();
  },
};

/** Remove says what follows first: on an invitation-only Social, off the weeks still to come too. */
export const RemoveAsksFirst: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove Sam Okafor from the invitations" }));
    await expect(canvas.getByRole("dialog", { name: "Remove Sam Okafor?" })).toHaveTextContent(/they come off its weeks still to come/);
  },
};

/** One of its own Social managers: names only. */
export const SocialManager: Story = {
  args: { players: [ALEX, JO, SAM].map((player) => ({ ...player, email: null })) },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("alex.carter@example.com")).toBeNull();
    await expect(canvas.getByRole("option", { name: "Jo Bennett" })).toBeInTheDocument();
  },
};

/** Not invitation only now: the list is kept, unused, for when it is again. */
export const KeptWhileOpen: Story = {
  args: { social: { ...SOCIAL, invitationOnly: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Every member can see this social for now/)).toBeVisible();
  },
};

/** Nobody invited yet. */
export const NoneYet: Story = {
  args: { players: [ALEX, JO, SAM].map((player) => ({ ...player, invited: false })) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Invited (0)" })).toBeVisible();
    await expect(canvas.queryByRole("list")).toBeNull();
  },
};

/** Everyone in the Club invited: nobody left to pick. */
export const EveryoneInvited: Story = {
  args: { players: [ALEX, JO, SAM].map((player) => ({ ...player, invited: true })) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Every member of Riverside Tennis Club is invited.")).toBeVisible();
  },
};

/** Ended: who was invited, and nothing to change. */
export const Ended: Story = {
  args: { social: { ...SOCIAL, ended: true } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: /from the invitations/ })).toBeNull();
    await expect(canvas.queryByLabelText("Invite a member")).toBeNull();
  },
};

/*
 * The real `inviteToSocial` and `uninviteFromSocial` (ADR-0042), with the API's reply scripted. They land on the
 * Social's page, which names the member from its list, so these render what it says above its cards, and take no
 * snapshot.
 */
const PAGE = `/manage/socials/${SOCIAL_ID}`;
const noSnapshot = { chromatic: { disableSnapshot: true } };

/** Where the action landed, as the Social's page reads the redirect's query. */
function Landed({ invitationOnly }: { invitationOnly: boolean }) {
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
          runsClub: true,
          invitationOnly,
        }}
        invitees={[ALEX, JO, SAM]}
      />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed invitationOnly={args.social.invitationOnly} />
    <SocialInvitations {...args} />
  </div>
);

/** Invited: the page names them. */
export const Invited: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ "PUT /socials/{socialId}/invitations/{playerId}": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("Invite a member"), JO.playerId);
    await userEvent.click(canvas.getByRole("button", { name: "Invite them" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent("All set! Jo Bennett is invited.");
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${JO.playerId}&notice=invitations.invited`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/invitations/{playerId}", {
      params: { path: { socialId: SOCIAL_ID, playerId: JO.playerId } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Taken off an invitation-only Social: off the weeks still to come too. */
export const TakenOff: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ "DELETE /socials/{socialId}/invitations/{playerId}": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove Sam Okafor from the invitations" }));
    await userEvent.click(canvas.getByRole("button", { name: "Remove from the invitations" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(
      "Done! Sam Okafor is off the invitations, and off the weeks still to come.",
    );
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/socials/{socialId}/invitations/{playerId}", {
      params: { path: { socialId: SOCIAL_ID, playerId: SAM.playerId } },
    });
  },
};

/** Whoever invited doesn't run it any more (a 403): a lost race, as if it went through, and no notice. */
export const NotTheirsToInvite: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ "PUT /socials/{socialId}/invitations/{playerId}": { status: 403 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("Invite a member"), JO.playerId);
    await userEvent.click(canvas.getByRole("button", { name: "Invite them" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${JO.playerId}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Nor taking someone off (a 403): the same. */
export const NotTheirsToTakeOff: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ "DELETE /socials/{socialId}/invitations/{playerId}": { status: 403 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove Sam Okafor from the invitations" }));
    await userEvent.click(canvas.getByRole("button", { name: "Remove from the invitations" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${SAM.playerId}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};
