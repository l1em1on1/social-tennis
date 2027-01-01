import { invitationWords as words } from "@/words/social-management";
import { clubStatsWords } from "@/words/club-stats";
import type { ReactNode } from "react";
import { ActionRow } from "@/components/ui/action-row";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { inviteToSocial, uninviteFromSocial } from "@/lib/actions/social-people";
import type { components } from "@/lib/api/schema";

/**
 * While it isn't invitation only, the list is kept for when it is again. Taken
 * off, they come off the weeks still to come, and nobody's told.
 */
export function SocialInvitations({
  social,
  players,
}: {
  social: { id: string; name: string; clubName: string; ended: boolean; invitationOnly: boolean };
  /** With emails for a Club manager. */
  players: components["schemas"]["SocialInvitee"][];
}): ReactNode {
  const invited = players.filter((player) => player.invited);
  const others = players.filter((player) => !player.invited);
  return (
    <Card title={words.title(invited.length)} aria-label={words.label}>
      <p className="text-sm text-fg-muted">
        {social.invitationOnly ? words.only : words.open} {clubStatsWords.invitationHint}
      </p>
      {invited.length > 0 && (
        <ul aria-label={words.list(social.name)} className="mt-2 divide-y divide-border">
          {invited.map((player) => (
            <ActionRow
              key={player.playerId}
              title={player.name}
              actions={
                !social.ended && (
                  <RemoveSheet
                    label={words.remove(player.name)}
                    title={words.confirmTitle(player.name)}
                    action={uninviteFromSocial}
                    fields={{ socialId: social.id, playerId: player.playerId }}
                    confirm={words.confirm}
                  >
                    {social.invitationOnly ? words.removedOnly(social.name) : words.removedOpen(social.name)}
                  </RemoveSheet>
                )
              }
            >
              {player.email}
            </ActionRow>
          ))}
        </ul>
      )}
      {!social.ended &&
        (others.length === 0 ? (
          <p className="mt-3 text-sm text-fg-muted">{words.everyone(social.clubName)}</p>
        ) : (
          <form action={inviteToSocial} className="mt-3 flex flex-col gap-3">
            <input type="hidden" name="socialId" value={social.id} />
            <Field id="invite-member" label={words.invite} hint={words.inviteHint}>
              {(control) => (
                <Select {...control} name="playerId" required defaultValue="">
                  <option value="" disabled>
                    {words.pick}
                  </option>
                  {others.map((player) => (
                    <option key={player.playerId} value={player.playerId}>
                      {player.email ? `${player.name} (${player.email})` : player.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SubmitButton variant="secondary" pendingLabel={words.inviting}>
              {words.submit}
            </SubmitButton>
          </form>
        ))}
    </Card>
  );
}
