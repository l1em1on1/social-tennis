import { requestWords as words } from "@/words/controls";
import type { ReactNode } from "react";
import { ButtonRow } from "./button-stack";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { SubmitButton } from "./submit-button";

/** `Approve` goes first and `Decline` after. */
export function RequestRow({ title, children, answers }: { title: ReactNode; children?: ReactNode; answers: ReactNode }): ReactNode {
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="min-w-0">
        <p className="font-medium break-words">{title}</p>
        <div className="text-sm break-words text-fg-muted">{children}</div>
      </div>
      <ButtonRow>{answers}</ButtonRow>
    </li>
  );
}

interface AnswerProps {
  action: (formData: FormData) => Promise<void>;
  fields: FormFields;
  /** Starts with its word: "Approve Anna Smith". */
  label: string;
}

export function Approve({ action, fields, label }: AnswerProps): ReactNode {
  return (
    <form action={action}>
      <HiddenFields fields={fields} />
      <SubmitButton variant="secondary" pendingLabel={words.approving} aria-label={label}>
        {words.approve}
      </SubmitButton>
    </form>
  );
}

export function Decline({ action, fields, label }: AnswerProps): ReactNode {
  return (
    <form action={action}>
      <HiddenFields fields={fields} />
      <SubmitButton variant="ghost" pendingLabel={words.declining} aria-label={label}>
        {words.decline}
      </SubmitButton>
    </form>
  );
}
