import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { setLevel } from "@/lib/actions/clubs";
import { LEVELS } from "@/lib/club";

/**
 * A Club manager's form for a member's Level, on its Members page: the Club's own for them, which says who its Socials
 * are for and where their Rating starts. Beside it, their Rating worked out from results (ADR-0044), to read: draws
 * and proposed ladders use it once the Club switches to it.
 */
export function LevelForm({
  member,
  view,
}: {
  // Numbers as the client types them: the API's document says `number | string`.
  member: {
    clubId: string;
    playerId: string;
    name: string;
    level: number | string | null;
    workedOutRating: number | string | null;
  };
  /** The view of the Members page it's on (`membersQuery`), to come back to. */
  view: string;
}) {
  const id = `grading-${member.playerId}`;
  return (
    <form action={setLevel} className="flex flex-col gap-4">
      <input type="hidden" name="clubId" value={member.clubId} />
      <input type="hidden" name="playerId" value={member.playerId} />
      <input type="hidden" name="name" value={member.name} />
      <input type="hidden" name="view" value={view} />
      <Field id={`${id}-level`} label="Level" hint="Who this club's socials are for: 1 to 5, and 5 is the strongest.">
        {(control) => (
          <Select {...control} name="level" defaultValue={member.level === null ? "" : Number(member.level)}>
            <option value="">Not set</option>
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <WorkedOutRating rating={member.workedOutRating} />
      <SubmitButton fullWidth pendingLabel="Saving…">
        Save
        <span className="sr-only"> {member.name}&apos;s level</span>
      </SubmitButton>
    </form>
  );
}

/** The member's Rating worked out from results each night: none before its first run. */
function WorkedOutRating({ rating }: { rating: number | string | null }) {
  return (
    <dl className="flex flex-col gap-1.5">
      <dt className="text-sm font-medium">Rating from results</dt>
      <dd className="tabular-nums">{rating === null ? "Not worked out yet" : Number(rating).toLocaleString("en-GB")}</dd>
      <dd className="text-sm text-fg-muted">
        We work it out each night from their games, starting at their level. Draws use it once the club switches to it.
      </dd>
    </dl>
  );
}
