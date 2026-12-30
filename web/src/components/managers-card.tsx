import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import { ActionRow } from "@/components/ui/action-row";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";

type Run = { field: "leagueId" | "socialId"; id: string; name: string };

/** One per login. The email is for a manager of the Club. */
type Candidate = { userId: string; names: string[]; email: string | null };

/**
 * Its own managers can't take it from themselves, so their own row has no
 * Remove: a manager of the Club does that.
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
  /** Sees emails, and takes it from anyone, themselves too. */
  runsClub: boolean;
  /** Their own row has no Remove unless they run the Club. */
  viewerId: string;
  intro: string;
  listLabel: string;
  /** A manager with no Player in the Club, as a row names them: "manager", or "social manager". */
  unnamed: string;
  remove: (formData: FormData) => Promise<void>;
  children: ReactNode;
}): ReactNode {
  return (
    <Card title={leagueManagerWords.managerCount(managers.length)}>
      <p className="text-sm text-fg-muted">{intro}</p>
      {managers.length > 0 && (
        <ul aria-label={listLabel} className="mt-2 divide-y divide-border">
          {managers.map(({ userId, name, email }) => {
            // Two with no Player in the Club are told apart by email.
            const who = name ?? email ?? leagueManagerWords.unnamed(unnamed);
            return (
              <ActionRow
                key={userId}
                title={name ?? leagueManagerWords.unnamedTitle(unnamed)}
                actions={
                  (runsClub || userId !== viewerId) && (
                    <RemoveSheet
                      label={leagueManagerWords.removeManager({ who, runName: run.name })}
                      title={leagueManagerWords.confirmManager(who)}
                      action={remove}
                      fields={{ [run.field]: run.id, userId }}
                      confirm={leagueManagerWords.removeRole}
                    >
                      {leagueManagerWords.lostRole(run.name)}
                      {children && name ? leagueManagerWords.restoreRole : null}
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

export function NobodyToGiveTo({ children }: { children: ReactNode }): ReactNode {
  return <p className="mt-3 text-sm text-fg-muted">{children}</p>;
}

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
      <SubmitButton variant="secondary" pendingLabel={leagueManagerWords.saving}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
