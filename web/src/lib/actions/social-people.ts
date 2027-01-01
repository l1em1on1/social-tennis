"use server";

import { ids, refuse, write, type Triage } from "@/lib/writes";
import { invitationNotices, socialManagerNotices } from "@/words/social-notices";
import { socialPage } from "@/lib/social-pages";

const backFromSocialManagers = (socialId: string): Triage => ({
  refused: socialManagerNotices.at(socialPage(socialId)).on(409, "changed"),
  // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
  lostRace: [403],
  land: socialPage(socialId),
});

export async function assignSocialManager(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId", "userId");
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/managers/{userId}", { params: { path } }), backFromSocialManagers(path.socialId));
}

/**
 * Someone who runs a Social takes it from another who does. The Club's managers still run it. Its own
 * managers can't take it from themselves, and aren't offered it; a refusal (`self-removal`) says so all the same.
 */
export async function unassignSocialManager(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/managers/{userId}", { params: { path } }), backFromSocialManagers(path.socialId));
}

/** Names whom by the Player: the page has their name. */
function backFromInvitations(
  formData: FormData,
  done: "invited" | "uninvited",
): { path: { socialId: string; playerId: string }; triage: Triage } | null {
  const path = ids(formData, "socialId");
  if (!path) return null;
  const player = ids(formData, "playerId");
  if (!player) refuse(invitationNotices.at(socialPage(path.socialId)).on(400, "pick"));
  const land = invitationNotices.at(`${socialPage(path.socialId)}?player=${player.playerId}`).done(done);
  // 403: they don't run it any more themselves, as for its managers (backFromSocialManagers): a lost race.
  return { path: { ...path, ...player }, triage: { lostRace: [403], land } };
}

export async function inviteToSocial(formData: FormData): Promise<void> {
  const back = backFromInvitations(formData, "invited");
  if (!back) return;
  await write((api) => api.PUT("/socials/{socialId}/invitations/{playerId}", { params: { path: back.path } }), back.triage);
}

/**
 * Someone who runs a Social takes a member off its invitations. While it's invitation only, they come off the weeks
 * still to come, and no longer see it. Nobody's told.
 */
export async function uninviteFromSocial(formData: FormData): Promise<void> {
  const back = backFromInvitations(formData, "uninvited");
  if (!back) return;
  await write((api) => api.DELETE("/socials/{socialId}/invitations/{playerId}", { params: { path: back.path } }), back.triage);
}
