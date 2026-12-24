import type { ReactNode } from "react";
import { ButtonRow } from "./button-stack";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { SubmitButton } from "./submit-button";

/** Someone waiting for an answer: who, what about, and the answers under them, `Approve` first and `Decline` after. */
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
  /** Its accessible name, starting with its word: "Approve Anna Smith". */
  label: string;
}

/** Says yes to a `RequestRow`: the main answer, outlined. */
export function Approve({ action, fields, label }: AnswerProps): ReactNode {
  return (
    <form action={action}>
      <HiddenFields fields={fields} />
      <SubmitButton variant="secondary" pendingLabel="Approving…" aria-label={label}>
        Approve
      </SubmitButton>
    </form>
  );
}

/** Says no to one: the quiet answer. */
export function Decline({ action, fields, label }: AnswerProps): ReactNode {
  return (
    <form action={action}>
      <HiddenFields fields={fields} />
      <SubmitButton variant="ghost" pendingLabel="Declining…" aria-label={label}>
        Decline
      </SubmitButton>
    </form>
  );
}
