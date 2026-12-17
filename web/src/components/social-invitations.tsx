import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { inviteToSocial, uninviteFromSocial } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";

/**
 * Who's invited to a Social, for those who run it: each member invited, taken off with a tap, and the Club's other
 * members to invite, picked by name as a week's list adds one. While it's invitation only, only they see it and reply,
 * whatever its limits. While it isn't, the list is kept for when it is again. Taken off, they come off the weeks
 * still to come, and nobody's told.
 */
export function SocialInvitations({
  social,
  players,
}: {
  social: { id: string; name: string; clubName: string; ended: boolean; invitationOnly: boolean };
  /** The Club's members by name, each saying whether they're invited; with emails for a Club manager. */
  players: components["schemas"]["SocialInvitee"][];
}) {
  const invited = players.filter((player) => player.invited);
  const others = players.filter((player) => !player.invited);
  return (
    <Card title={`Invited (${invited.length})`} aria-label="Invitations">
      <p className="text-sm text-fg-muted">
        {social.invitationOnly
          ? "Only those invited see this social and can reply, whatever their level or gender. Whoever runs it sees it too."
          : "Every member can see this social for now. Turn on Invitation only in its settings, and only those invited will."}
      </p>
      {invited.length > 0 && (
        <ul aria-label={`Invited to ${social.name}`} className="mt-2 divide-y divide-border">
          {invited.map((player) => (
            <li key={player.playerId} className="flex min-h-12 items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{player.name}</p>
                {player.email && <p className="truncate text-sm text-fg-muted">{player.email}</p>}
              </div>
              {!social.ended && (
                <form action={uninviteFromSocial}>
                  <input type="hidden" name="socialId" value={social.id} />
                  <input type="hidden" name="playerId" value={player.playerId} />
                  <SubmitIconButton icon="cross" tone="danger" label={`Take ${player.name} off the invitations`} />
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {!social.ended &&
        (others.length === 0 ? (
          <p className="mt-3 text-sm text-fg-muted">Every member of {social.clubName} is invited.</p>
        ) : (
          <form action={inviteToSocial} className="mt-3 flex flex-col gap-3">
            <input type="hidden" name="socialId" value={social.id} />
            <Field
              id="invite-member"
              label="Invite a member"
              hint="We'll email them to say so, unless they've turned off Email me about my games and socials in Profiles."
            >
              {(control) => (
                <Select {...control} name="playerId" required defaultValue="">
                  <option value="" disabled>
                    Pick a member…
                  </option>
                  {others.map((player) => (
                    <option key={player.playerId} value={player.playerId}>
                      {player.email ? `${player.name} (${player.email})` : player.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SubmitButton variant="secondary" pendingLabel="Inviting…">
              Invite them
            </SubmitButton>
          </form>
        ))}
    </Card>
  );
}
