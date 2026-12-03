import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignSocialManager, unassignSocialManager } from "@/lib/actions";
import type { components } from "@/lib/api/schema";

/**
 * Who runs a Social, besides its Club's managers (#15), as a League's Managers card says it (#220). A manager of the
 * Club gives it to a Social manager there, and takes it back; nobody else can, as #329 decided. Only someone holding
 * the Social manager role is offered: a Social is given to a Social manager.
 */
export function SocialManagers({
  social,
  couldRun,
}: {
  social: {
    id: string;
    name: string;
    clubName: string;
    ended: boolean;
    managers: components["schemas"]["SocialManagerSummary"][];
    canAssignManagers: boolean;
  };
  /** The Club's Social managers who don't run it yet, one per login: their Players' names, and their email. */
  couldRun: { userId: string; names: string[]; email: string }[];
}) {
  const { managers, canAssignManagers } = social;
  return (
    <Card title={`Managers (${managers.length})`}>
      <p className="text-sm text-fg-muted">
        {managers.length === 0
          ? "Run by the club's managers."
          : canAssignManagers
            ? "They run this social. The club's managers run it too."
            : "Those who run this social, beside the club's managers."}
      </p>
      {managers.length > 0 && (
        <ul aria-label={`Managers of ${social.name}`} className="mt-2 divide-y divide-border">
          {managers.map((manager) => {
            const who = manager.name ?? "A social manager";
            const told = manager.name ?? manager.email ?? "a social manager";
            return (
              <li key={manager.userId} className="flex min-h-12 items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{who}</p>
                  {manager.email && <p className="truncate text-sm text-fg-muted">{manager.email}</p>}
                </div>
                {canAssignManagers && (
                  <form action={unassignSocialManager}>
                    <input type="hidden" name="socialId" value={social.id} />
                    <input type="hidden" name="userId" value={manager.userId} />
                    <SubmitIconButton icon="cross" tone="danger" label={`Take ${social.name} back from ${told}`} />
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canAssignManagers &&
        !social.ended &&
        (couldRun.length === 0 ? (
          <p className="mt-3 text-sm text-fg-muted">
            {managers.length === 0
              ? `${social.clubName} has no social managers to give it to. Make someone one on Manage, from their role.`
              : `Every social manager at ${social.clubName} runs it already.`}
          </p>
        ) : (
          <form action={assignSocialManager} className="mt-3 flex flex-col gap-3">
            <input type="hidden" name="socialId" value={social.id} />
            <Field id="give-social" label="Give this social to" hint="One of the club's social managers. They run it beside you.">
              {(control) => (
                <Select {...control} name="userId" required defaultValue="">
                  <option value="" disabled>
                    Pick a social manager…
                  </option>
                  {couldRun.map((login) => (
                    <option key={login.userId} value={login.userId}>
                      {login.names.join(", ")} ({login.email})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SubmitButton variant="secondary" pendingLabel="Saving…">
              Give them the social
            </SubmitButton>
          </form>
        ))}
    </Card>
  );
}
