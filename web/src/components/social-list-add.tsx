import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addGuestToSocialList, addPlayerToSocialList } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import { LEVELS } from "@/lib/club";
import { SOCIAL_LIMITS } from "@/lib/social";

/**
 * Its managers add to a week's list while it's open, and on the night: a member of the Club who isn't In, whatever
 * the Social's limits, or a guest with no account, by name with an optional Level, whose start the draw counts them at.
 * Either goes In, at the end. On an invitation-only Social, a member not invited is invited too, and told (CONTEXT.md,
 * Social), so the form says so. One button under the list opens both forms in a sheet; the page says who was added.
 */
export function SocialListAdd({
  socialId,
  date,
  clubName,
  invitationOnly,
  addable,
}: {
  socialId: string;
  date: string;
  clubName: string;
  invitationOnly: boolean;
  /** The Club's members not In that week, by name; with emails for a Club manager. */
  addable: components["schemas"]["SocialAddablePlayer"][];
}): ReactNode {
  return (
    <Sheet
      title="Add to the list"
      trigger={
        <>
          <span aria-hidden="true">+</span> Add a member or a guest
        </>
      }
      triggerClassName="w-full"
    >
      <div className="flex flex-col gap-6">
        {addable.length === 0 ? (
          <p className="text-sm text-fg-muted">Every member of {clubName} is on the list already.</p>
        ) : (
          <form action={addPlayerToSocialList} className="flex flex-col gap-3">
            <input type="hidden" name="socialId" value={socialId} />
            <input type="hidden" name="date" value={date} />
            <Field
              id="add-member"
              label="A member"
              hint={
                invitationOnly
                  ? "In at the end of the list. Not invited yet? We'll invite them to the social too, and let them know."
                  : "In at the end of the list, even if the social isn't for their level or gender."
              }
            >
              {(control) => (
                <Select {...control} name="playerId" required defaultValue="">
                  <option value="" disabled>
                    Pick a member…
                  </option>
                  {addable.map((member) => (
                    <option key={member.playerId} value={member.playerId}>
                      {member.email ? `${member.name} (${member.email})` : member.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SubmitButton variant="secondary" pendingLabel="Adding…">
              Add to the list
            </SubmitButton>
          </form>
        )}

        <form action={addGuestToSocialList} className="flex flex-col gap-3 border-t border-border pt-4">
          <input type="hidden" name="socialId" value={socialId} />
          <input type="hidden" name="date" value={date} />
          <Field id="add-guest" label="A guest's name" hint="Someone without an account. We keep their name with this week for 24 months.">
            {(control) => <Input {...control} name="name" required maxLength={SOCIAL_LIMITS.guestName} autoComplete="off" />}
          </Field>
          <GuestLevel />
          <SubmitButton variant="secondary" pendingLabel="Adding…">
            Add the guest
          </SubmitButton>
        </form>
      </div>
    </Sheet>
  );
}

/** A guest's level: the draw counts them at its start, as it does a member with no results yet. */
function GuestLevel(): ReactNode {
  return (
    <Field
      id="add-guest-level"
      label="Their level (optional)"
      hint="For even games: 1 to 5, and 5 is the strongest. Not sure? They count as level 1."
    >
      {(control) => (
        <Select {...control} name="level" defaultValue="" className="w-28">
          <option value="">Not sure</option>
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
