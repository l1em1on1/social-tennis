import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";

/** What the card is about, as its forms name it: a League or a Social, by its id. */
type Run = { field: "leagueId" | "socialId"; id: string };

/** Someone who could be given it, one per login: their Players' names, and their email for a manager of the Club. */
type Candidate = { userId: string; names: string[]; email: string | null };

/**
 * Who runs a League or a Social, besides its Club's managers: the same card for both, each with its own words. Its own
 * managers can't take it from themselves, so their own row has no cross: a manager of the Club does that. What follows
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
  removal,
  children,
}: {
  run: Run;
  managers: { userId: string; name: string | null; email: string | null }[];
  /** The viewer runs the Club: sees emails, and takes it from anyone, themselves too. */
  runsClub: boolean;
  /** Who's looking, so their own row has no cross unless they run the Club. */
  viewerId: string;
  /** Under the title: who runs it, in a line. */
  intro: string;
  listLabel: string;
  /** A manager with no Player in the Club, as a row names them: "manager", or "social manager". */
  unnamed: string;
  removal: {
    action: (formData: FormData) => Promise<void>;
    /** The cross's label, for who it removes: two with no Player in the Club are told apart by email. */
    label: (who: string) => string;
  };
  children: ReactNode;
}) {
  return (
    <Card title={`Managers (${managers.length})`}>
      <p className="text-sm text-fg-muted">{intro}</p>
      {managers.length > 0 && (
        <ul aria-label={listLabel} className="mt-2 divide-y divide-border">
          {managers.map((manager) => (
            <li key={manager.userId} className="flex min-h-12 items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{manager.name ?? `A ${unnamed}`}</p>
                {manager.email && <p className="truncate text-sm text-fg-muted">{manager.email}</p>}
              </div>
              {(runsClub || manager.userId !== viewerId) && (
                <form action={removal.action}>
                  <input type="hidden" name={run.field} value={run.id} />
                  <input type="hidden" name="userId" value={manager.userId} />
                  <SubmitIconButton icon="cross" tone="danger" label={removal.label(manager.name ?? manager.email ?? `a ${unnamed}`)} />
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {children}
    </Card>
  );
}

/** Under the managers: nobody else can be given it, and why. */
export function NobodyToGiveTo({ children }: { children: ReactNode }) {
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
}) {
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
