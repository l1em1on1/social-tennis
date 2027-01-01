import { levelWords } from "@/words/members";
import { memberSearchWords } from "@/words/member-search";
import { clubRatingsWords } from "@/words/club-ratings";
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
    doublesRating: number | null;
    singlesRating: number | null;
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
      <Field id={`${id}-level`} label={memberSearchWords.level} hint={levelWords.hint}>
        {(control) => (
          <Select {...control} name="level" defaultValue={member.level === null ? "" : member.level}>
            <option value="">{levelWords.notSet}</option>
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="flex flex-col gap-1.5">
        <dl className="flex flex-col gap-3">
          <WorkedOutRating label={levelWords.doubles} rating={member.doublesRating} />
          <WorkedOutRating label={levelWords.singles} rating={member.singlesRating} />
        </dl>
        <p className="text-sm text-fg-muted">{levelWords.guide}</p>
      </div>
      <SubmitButton fullWidth pendingLabel={levelWords.saving}>
        {levelWords.save}
        <span className="sr-only"> {levelWords.title(member.name)}</span>
      </SubmitButton>
    </form>
  );
}

/** None before the first nightly run. */
function WorkedOutRating({ label, rating }: { label: string; rating: number | null }): ReactNode {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="tabular-nums">{rating === null ? clubRatingsWords.pending : rating.toLocaleString("en-GB")}</dd>
    </div>
  );
}
