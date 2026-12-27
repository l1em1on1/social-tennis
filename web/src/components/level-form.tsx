import type { ReactNode } from "react";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { setLevel } from "@/lib/actions/clubs";
import { LEVELS } from "@/lib/club";

export function LevelForm({
  member,
  view,
}: {
  member: {
    clubId: string;
    playerId: string;
    name: string;
    level: number | null;
    workedOutRating: number | null;
  };
  /** The view of the Members page it's on (`membersQuery`), to come back to. */
  view: string;
}): ReactNode {
  const id = `grading-${member.playerId}`;
  return (
    <form action={setLevel} className="flex flex-col gap-4">
      <input type="hidden" name="clubId" value={member.clubId} />
      <input type="hidden" name="playerId" value={member.playerId} />
      <input type="hidden" name="name" value={member.name} />
      <input type="hidden" name="view" value={view} />
      <Field
        id={`${id}-level`}
        label="Level"
        hint="Which of this club's socials and coaching they can join: 1 to 5, and 5 is the strongest."
      >
        {(control) => (
          <Select {...control} name="level" defaultValue={member.level === null ? "" : member.level}>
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

/** None before the first nightly run. */
function WorkedOutRating({ rating }: { rating: number | null }): ReactNode {
  return (
    <dl className="flex flex-col gap-1.5">
      <dt className="text-sm font-medium">Rating from results</dt>
      <dd className="tabular-nums">{rating === null ? "Not worked out yet" : rating.toLocaleString("en-GB")}</dd>
      <dd className="text-sm text-fg-muted">
        We work it out each night from their games, starting at their level. Draws use it once the club switches to it, unless a social goes
        by its own.
      </dd>
    </dl>
  );
}
