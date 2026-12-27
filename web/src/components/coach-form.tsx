"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/text-area-field";
import { saveCoach } from "@/lib/actions/coaching";
import { COACHING_LIMITS, type Coach } from "@/lib/coaching";
import { manageCoachingWords } from "@/words/coaching";

const { form: words } = manageCoachingWords;
const { coach: fields } = words;

export function CoachForm({ clubId, coach }: { clubId: string; coach?: Coach }): ReactNode {
  const [state, action] = useActionState(saveCoach, { errors: {} });
  // Controlled, every one: React resets a form's uncontrolled fields when its action finishes, which would wipe them on a refusal.
  const [name, setName] = useState(coach?.name ?? "");
  const [email, setEmail] = useState(coach?.email ?? "");
  const [about, setAbout] = useState(coach?.about ?? "");
  const error = (field: string): string | undefined => state.errors[field]?.join(" ");
  const refused = Object.keys(state.errors).length > 0;

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="clubId" value={clubId} />
      {coach && <input type="hidden" name="coachId" value={coach.id} />}
      {refused && <ErrorState title={words.refusedTitle} description={error("form") ?? words.refused} />}
      <Field id="coach-name" {...fields.name} error={error("name")}>
        {(control) => (
          <Input
            {...control}
            name="name"
            required
            maxLength={COACHING_LIMITS.name}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <Field id="coach-email" {...fields.email} error={error("email")}>
        {(control) => (
          <Input
            {...control}
            name="email"
            type="email"
            required
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </Field>
      <TextAreaField
        id="coach-about"
        {...fields.about}
        error={error("about")}
        name="about"
        maxLength={COACHING_LIMITS.about}
        value={about}
        onChange={(event) => setAbout(event.target.value)}
      />
      <SubmitButton fullWidth pendingLabel={words.pending}>
        {words.save}
      </SubmitButton>
    </form>
  );
}
