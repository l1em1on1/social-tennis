import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { setLevelAndRating } from "@/lib/actions";
import { LEVELS } from "@/lib/club";

/** The API's range for a Rating (Player.MinRating to MaxRating). */
const MIN_RATING = 1;
const MAX_RATING = 10_000;

/**
 * A Club manager's form for a member's Level and Rating, on its Members page. Both are the Club's own for them: Level
 * says who its Socials are for; Rating evens out games. Beside the Rating they give, the one worked out from results
 * (ADR-0044), which draws and proposed ladders read once the Club switches to it.
 */
export function LevelRatingForm({
  member,
  view,
}: {
  // Numbers as the client types them: the API's document says `number | string`.
  member: {
    clubId: string;
    playerId: string;
    name: string;
    level: number | string | null;
    rating: number | string;
    workedOutRating: number | string | null;
  };
  /** The view of the Members page it's on (`membersQuery`), to come back to. */
  view: string;
}) {
  const id = `grading-${member.playerId}`;
  return (
    <form action={setLevelAndRating} className="flex flex-col gap-4">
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
      <Field id={`${id}-rating`} label="Rating" hint="For even games: the higher, the stronger. Everyone starts at 1.">
        {(control) => (
          <Input
            {...control}
            name="rating"
            type="number"
            inputMode="numeric"
            min={MIN_RATING}
            max={MAX_RATING}
            step={1}
            required
            defaultValue={Number(member.rating)}
          />
        )}
      </Field>
      <WorkedOutRating rating={member.workedOutRating} />
      <SubmitButton fullWidth pendingLabel="Saving…">
        Save
        <span className="sr-only"> {member.name}&apos;s level and rating</span>
      </SubmitButton>
    </form>
  );
}

/** The member's Rating worked out from results each night, beside the one given: none before its first run. */
function WorkedOutRating({ rating }: { rating: number | string | null }) {
  return (
    <dl className="flex flex-col gap-1.5">
      <dt className="text-sm font-medium">Rating from results</dt>
      <dd className="tabular-nums">{rating === null ? "Not worked out yet" : Number(rating).toLocaleString("en-GB")}</dd>
      <dd className="text-sm text-fg-muted">
        We work it out each night from their games, starting at their level. Draws and league starts use it once you switch to it on Manage.
      </dd>
    </dl>
  );
}
