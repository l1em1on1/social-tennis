import { listAddWords as words } from "@/words/social-list-planner";
import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addGuestToSocialList, addPlayerToSocialList } from "@/lib/actions/social-list";
import type { components } from "@/lib/api/schema";
import { LEVELS } from "@/lib/club";
import { SOCIAL_LIMITS } from "@/lib/social";

/**
 * A member goes In whatever the Social's limits. A guest has no account: the
 * draw counts them at their Level's start. On an invitation-only Social, a
 * member not invited is invited too, and told (CONTEXT.md, Social), so the form
 * says so.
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
  /** With emails for a Club manager. */
  addable: components["schemas"]["SocialAddablePlayer"][];
}): ReactNode {
  return (
    <Sheet
      title={words.title}
      trigger={
        <>
          <span aria-hidden="true">+</span> {words.trigger}
        </>
      }
      triggerClassName="w-full"
    >
      <div className="flex flex-col gap-6">
        {addable.length === 0 ? (
          <p className="text-sm text-fg-muted">{words.everyone(clubName)}</p>
        ) : (
          <form action={addPlayerToSocialList} className="flex flex-col gap-3">
            <input type="hidden" name="socialId" value={socialId} />
            <input type="hidden" name="date" value={date} />
            <Field id="add-member" label={words.member} hint={invitationOnly ? words.invitedHint : words.memberHint}>
              {(control) => (
                <Select {...control} name="playerId" required defaultValue="">
                  <option value="" disabled>
                    {words.pick}
                  </option>
                  {addable.map((member) => (
                    <option key={member.playerId} value={member.playerId}>
                      {member.email ? `${member.name} (${member.email})` : member.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SubmitButton variant="secondary" pendingLabel={words.adding}>
              {words.submit}
            </SubmitButton>
          </form>
        )}

        <form action={addGuestToSocialList} className="flex flex-col gap-3 border-t border-border pt-4">
          <input type="hidden" name="socialId" value={socialId} />
          <input type="hidden" name="date" value={date} />
          <Field id="add-guest" label={words.guest} hint={words.guestHint}>
            {(control) => <Input {...control} name="name" required maxLength={SOCIAL_LIMITS.guestName} autoComplete="off" />}
          </Field>
          <GuestLevel />
          <SubmitButton variant="secondary" pendingLabel={words.adding}>
            {words.submitGuest}
          </SubmitButton>
        </form>
      </div>
    </Sheet>
  );
}

function GuestLevel(): ReactNode {
  return (
    <Field id="add-guest-level" label={words.level} hint={words.levelHint}>
      {(control) => (
        <Select {...control} name="level" defaultValue="" className="w-28">
          <option value="">{words.notSure}</option>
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
