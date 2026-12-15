import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignLeagueManager, unassignLeagueManager } from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import type { League } from "./roster";

/**
 * Who runs the League. A manager of its Club gives it to any member, making them a league manager; its own managers
 * give it to another league manager, and take it from the others.
 */
export function ManagersCard({
  league,
  couldManage,
  viewerId,
}: {
  league: League;
  couldManage: components["schemas"]["GetLeagueAddableManagersResponse"]["managers"];
  viewerId: string;
}) {
  return (
    <Card title={`Managers (${league.managers.length})`}>
      <p className="text-sm text-fg-muted">
        {league.managers.length === 0
          ? "Run by the club's managers."
          : league.runsClub
            ? "They run this league. The club's managers run it too."
            : "Those who run this league, beside the club's managers."}
      </p>
      {league.managers.length > 0 && (
        <ul aria-label="Managers of this league" className="mt-2 divide-y divide-border">
          {league.managers.map((manager) => {
            const who = manager.name ?? "A manager";
            // Two with no Player in the Club are told apart by email: a manager of the Club sees it.
            const told = manager.name ?? manager.email ?? "a manager";
            return (
              <li key={manager.userId} className="flex min-h-12 items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{who}</p>
                  {manager.email && <p className="truncate text-sm text-fg-muted">{manager.email}</p>}
                </div>
                {/* Its own managers can't take it from themselves: a manager of the Club does that. */}
                {(league.runsClub || manager.userId !== viewerId) && (
                  <form action={unassignLeagueManager}>
                    <input type="hidden" name="leagueId" value={league.id} />
                    <input type="hidden" name="userId" value={manager.userId} />
                    <SubmitIconButton icon="cross" tone="danger" label={`Remove ${told} as a manager of ${league.name}`} />
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {couldManage.length === 0 ? (
        <p className="mt-3 text-sm text-fg-muted">
          {league.runsClub
            ? `Everyone with a player in ${league.clubName} runs this league.`
            : `Every league manager at ${league.clubName} runs it already. A manager of the club can make someone else one.`}
        </p>
      ) : (
        <form action={assignLeagueManager} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="leagueId" value={league.id} />
          <Field
            id="add-manager"
            label="Give this league to"
            hint={
              league.runsClub
                ? "Anyone with a player in the club. They run this league, and become a league manager here if they aren't one."
                : "One of the club's league managers. They run it beside you."
            }
          >
            {(control) => (
              <Select {...control} name="userId" required defaultValue="">
                <option value="" disabled>
                  {league.runsClub ? "Pick a member…" : "Pick a league manager…"}
                </option>
                {couldManage.map((login) => (
                  <option key={login.userId} value={login.userId}>
                    {login.email ? `${login.names.join(", ")} (${login.email})` : login.names.join(", ")}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SubmitButton variant="secondary" pendingLabel="Saving…">
            {league.runsClub ? "Make league manager" : "Give them the league"}
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
