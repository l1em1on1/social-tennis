import { adminWords } from "@/words/admin";
import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createClub, renameClub } from "@/lib/actions/admin";

/** Matches the API's limit (Club.NameMaxLength). */
const NAME_MAX_LENGTH = 200;

interface ClubNameFormProps {
  /** Unique on the page: there is one form per Club on Admin. */
  id: string;
  submitLabel: string;
  /** Without it the form creates one. */
  club?: { id: string; name: string };
}

export function ClubNameForm({ id, submitLabel, club }: ClubNameFormProps): ReactNode {
  return (
    <form action={club ? renameClub : createClub} className="flex flex-col gap-4">
      {club && <input type="hidden" name="clubId" value={club.id} />}
      <Field id={id} label={adminWords.clubName}>
        {(control) => <Input {...control} name="name" required maxLength={NAME_MAX_LENGTH} autoComplete="off" defaultValue={club?.name} />}
      </Field>
      <SubmitButton fullWidth pendingLabel={adminWords.saving}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
