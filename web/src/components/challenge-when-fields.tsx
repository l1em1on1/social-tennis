import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { hhmm } from "@/lib/times";
import { challengeWords } from "@/words/challenges";

export interface ChallengeWhen {
  date: string;
  startTime?: string | null;
  court?: string | null;
}

export function ChallengeWhenFields({
  from,
  firstDay,
  lastDay,
  error,
}: {
  from?: ChallengeWhen;
  firstDay: string;
  lastDay: string;
  error: (field: string) => string | undefined;
}): ReactNode {
  const words = challengeWords.when;
  return (
    <>
      <Field id="challenge-date" label={words.date} error={error("date")}>
        {(control) => <Input {...control} name="date" type="date" required min={firstDay} max={lastDay} defaultValue={from?.date} />}
      </Field>
      <Field id="challenge-start" label={words.start} error={error("startTime")}>
        {(control) => <Input {...control} name="startTime" type="time" defaultValue={from?.startTime ? hhmm(from.startTime) : ""} />}
      </Field>
      <Field id="challenge-court" label={words.court.label} hint={words.court.hint} error={error("court")}>
        {(control) => <Input {...control} name="court" maxLength={50} autoComplete="off" defaultValue={from?.court ?? ""} />}
      </Field>
    </>
  );
}
