import type { ReactNode } from "react";
import { ActionRow } from "@/components/ui/action-row";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";

/** What the card is about, as its forms name it: a League or a Social, by its id and name. */
type Run = { field: "leagueId" | "socialId"; id: string; name: string };

/** Someone who could be given it, one per login: their Players' names, and their email for a manager of the Club. */
type Candidate = { userId: string; names: string[]; email: string | null };

/**
 * Who runs a League or a Social, besides its Club's managers: the same card for both, each with its own words. Its own
 * managers can't take it from themselves, so their own row has no Remove: a manager of the Club does that. What follows
 * the list is the caller's: `GiveToManager`, or why there's nobody to give it to.
 */
export function ManagersCard({
  run,
  managers,
  runsClub,
  viewerId,
  intro,
  listLabel,
  unnamed,
  remove,
  children,
}: {
  run: Run;
  managers: { userId: string; name: string | null; email: string | null }[];
  /** The viewer runs the Club: sees emails, and takes it from anyone, themselves too. */
  runsClub: boolean;
  /** Who's looking, so their own row has no Remove unless they run the Club. */
  viewerId: string;
  /** Under the title: who runs it, in a line. */
  intro: string;
  listLabel: string;
  /** A manager with no Player in the Club, as a row names them: "manager", or "social manager". */
  unnamed: string;
  /** Takes it back from one of them. */
  remove: (formData: FormData) => Promise<void>;
  children: ReactNode;
}): ReactNode {
  return (
    <Card title={`Managers (${managers.length})`}>
      <p className="text-sm text-fg-muted">{intro}</p>
      {managers.length > 0 && (
        <ul aria-label={listLabel} className="mt-2 divide-y divide-border">
          {managers.map(({ userId, name, email }) => {
            // Two with no Player in the Club are told apart by email.
            const who = name ?? email ?? `a ${unnamed}`;
            return (
              <ActionRow
                key={userId}
                title={name ?? `A ${unnamed}`}
                actions={
                  (runsClub || userId !== viewerId) && (
                    <RemoveSheet
                      label={`Remove ${who} as a manager of ${run.name}`}
                      title={`Remove ${who} as a manager?`}
                      action={remove}
                      fields={{ [run.field]: run.id, userId }}
                      confirm="Remove as a manager"
                    >
                      They won&apos;t be on this list any more, or run {run.name}, unless they manage the club.
                      {children && name ? " You can give it to them again." : null}
                    </RemoveSheet>
                  )
                }
              >
                {email}
              </ActionRow>
            );
          })}
        </ul>
      )}
      {children}
    </Card>
  );
}

/** Under the managers: nobody else can be given it, and why. */
export function NobodyToGiveTo({ children }: { children: ReactNode }): ReactNode {
  return <p className="mt-3 text-sm text-fg-muted">{children}</p>;
}

/** Under the managers: the form that gives it to one more of those who could run it. */
export function GiveToManager({
  run,
  action,
  id,
  label,
  hint,
  placeholder,
  candidates,
  submitLabel,
}: {
  run: Run;
  action: (formData: FormData) => Promise<void>;
  id: string;
  label: string;
  hint: string;
  placeholder: string;
  candidates: Candidate[];
  submitLabel: string;
}): ReactNode {
  return (
    <form action={action} className="mt-3 flex flex-col gap-3">
      <input type="hidden" name={run.field} value={run.id} />
      <Field id={id} label={label} hint={hint}>
        {(control) => (
          <Select {...control} name="userId" required defaultValue="">
            <option value="" disabled>
              {placeholder}
            </option>
            {candidates.map((login) => (
              <option key={login.userId} value={login.userId}>
                {login.email ? `${login.names.join(", ")} (${login.email})` : login.names.join(", ")}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <SubmitButton variant="secondary" pendingLabel="Saving…">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
