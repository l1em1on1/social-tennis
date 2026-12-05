import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { setLevelAndRating } from "@/lib/actions";

/** The club's grouping (Player.MinLevel to MaxLevel), 5 the strongest. */
const LEVELS = [1, 2, 3, 4, 5];

/** The API's range for a Rating (Player.MinRating to MaxRating). */
const MIN_RATING = 1;
const MAX_RATING = 10_000;

/**
 * A Club manager's form for a member's Level and Rating, on Manage (#15). Level
 * is the Club's own for them (#340), and says who its Socials are for; Rating
 * evens out games. Rating was hidden from every screen in #161 until something
 * used it: Socials pair by it.
 */
export function LevelRatingForm({
  member,
}: {
  // Numbers as the client types them: the API's document says `number | string` (#292, candidate 6).
  member: { clubId: string; playerId: string; name: string; level: number | string | null; rating: number | string };
}) {
  const id = `grading-${member.playerId}`;
  return (
    <form action={setLevelAndRating} className="flex flex-col gap-4">
      <input type="hidden" name="clubId" value={member.clubId} />
      <input type="hidden" name="playerId" value={member.playerId} />
      <input type="hidden" name="name" value={member.name} />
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
      <SubmitButton fullWidth pendingLabel="Saving…">
        Save
        <span className="sr-only"> {member.name}&apos;s level and rating</span>
      </SubmitButton>
    </form>
  );
}
