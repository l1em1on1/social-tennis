import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignSocialManager, unassignSocialManager } from "@/lib/actions";
import type { components } from "@/lib/api/schema";

/**
 * Who runs a Social, besides its Club's managers (#15), as a League's Managers card says it (#220). Whoever runs it
 * gives it to another Social manager of the Club, and takes it back (#341): a manager of the Club, or one of its own
 * managers, for when they're away. Only someone holding the Social manager role is offered: a Social is given to a
 * Social manager. Its own managers can't take it from themselves, so their own row has no cross: a manager of the
 * Club does that.
 */
export function SocialManagers({
  social,
  couldRun,
  viewerId,
}: {
  social: {
    id: string;
    name: string;
    clubName: string;
    ended: boolean;
    managers: components["schemas"]["SocialManagerSummary"][];
    /** The viewer runs the Club: sees emails, and takes it from anyone, themselves too. */
    runsClub: boolean;
  };
  /** The Club's Social managers who don't run it yet, one per login: their Players' names, and their email for a Club manager. */
  couldRun: { userId: string; names: string[]; email: string | null }[];
  /** Who's looking, so their own row has no cross unless they run the Club. */
  viewerId: string;
}) {
  const { managers, runsClub } = social;
  return (
    <Card title={`Managers (${managers.length})`}>
      <p className="text-sm text-fg-muted">
        {managers.length === 0
          ? "Run by the club's managers."
          : runsClub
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
                {(runsClub || manager.userId !== viewerId) && (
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
      {!social.ended &&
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
                      {login.email ? `${login.names.join(", ")} (${login.email})` : login.names.join(", ")}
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
