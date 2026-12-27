import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { LEVELS, type LevelRange } from "@/lib/club";

type End = keyof LevelRange;

const LABELS: Record<End, string> = { minLevel: "From level", maxLevel: "To level" };

/** Controlled: React resets a form's uncontrolled fields when its action finishes, which would wipe them on a refusal. */
function LevelField({ id, end, start, error }: { id: string; end: End; start: number | null; error?: string }): ReactNode {
  const [level, setLevel] = useState(start === null ? "" : String(start));
  return (
    <Field id={id} label={LABELS[end]} error={error}>
      {(control) => (
        <Select {...control} name={end} value={level} onChange={(event) => setLevel(event.target.value)}>
          <option value="">Any</option>
          {LEVELS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function LevelRangeFields({
  prefix,
  start,
  noLevel,
  error,
}: {
  prefix: string;
  start: LevelRange;
  /** What a range means for a Player with no Level. */
  noLevel: string;
  error: (field: string) => string | undefined;
}): ReactNode {
  return (
    <>
      <div className="flex gap-4">
        <LevelField id={`${prefix}-min-level`} end="minLevel" start={start.minLevel} error={error("minLevel")} />
        <LevelField id={`${prefix}-max-level`} end="maxLevel" start={start.maxLevel} error={error("maxLevel")} />
      </div>
      <p className="text-sm text-fg-muted">
        Levels go from 1 to 5, and 5 is the strongest. Pick both ends, or leave both at Any. {noLevel}
      </p>
    </>
  );
}
