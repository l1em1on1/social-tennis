"use client";

import { useActionState, type ReactNode } from "react";
import { ChallengeWhenFields, type ChallengeWhen } from "@/components/challenge-when-fields";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { arrangeChallenge } from "@/lib/actions/challenges";
import { keepEntries } from "@/lib/keep-entries";
import { challengeWords } from "@/words/challenges";

/** Give it a `key` of what's saved, so a change starts it again. */
export function ChallengeChangeForm({
  challengeId,
  playerId,
  from,
  today,
  lastDay,
}: {
  challengeId: string;
  playerId: string;
  from: ChallengeWhen;
  today: string;
  lastDay: string;
}): ReactNode {
  const words = challengeWords.when;
  const [state, formAction] = useActionState(arrangeChallenge, { errors: {} });
  const error = (field: string): string | undefined => state.errors[field]?.join(" ");
  return (
    <form action={formAction} onReset={keepEntries} className="flex flex-col gap-3">
      <HiddenFields fields={{ challengeId, playerId }} />
      {Object.keys(state.errors).length > 0 && (
        <ErrorState title={challengeWords.form.failed} description={error("form") ?? challengeWords.form.fix} />
      )}
      <ChallengeWhenFields from={from} firstDay={today} lastDay={lastDay} error={error} />
      <p className="text-sm text-fg-muted">{words.hint}</p>
      <div>
        <SubmitButton variant="secondary" pendingLabel={words.saving}>
          {words.save}
        </SubmitButton>
      </div>
    </form>
  );
}
