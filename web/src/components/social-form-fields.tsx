import { useState, type ReactNode } from "react";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Checkbox, Field, controlClasses } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { LEVELS } from "@/lib/club";
import { cx } from "@/lib/cx";
import {
  RIVER_STARTS,
  SOCIAL_FORMATS,
  SOCIAL_GENDERS,
  SOCIAL_LIMITS,
  SOCIAL_RATING_WEIGHTS,
  SOCIAL_SINGLES,
  type RiverStart,
  type SocialFormat,
  type SocialGender,
  type SocialRatingWeight,
  type SocialSingles,
} from "@/lib/social";

/** What the API refused in a field, if anything. */
export type FieldError = (field: string) => string | undefined;

// Every field below is controlled: React resets a form's uncontrolled fields when its action finishes, which would wipe
// them on a refusal.

export function DrawFields({
  prefix,
  start,
  singles,
  onSingles,
  error,
}: {
  prefix: string;
  start: { format: SocialFormat; riverStart: RiverStart | null };
  singles: SocialSingles;
  onSingles: (singles: SocialSingles) => void;
  error: FieldError;
}): ReactNode {
  const [format, setFormat] = useState<SocialFormat>(start.format);
  const [riverStart, setRiverStart] = useState<RiverStart>(start.riverStart ?? "ByLevel");
  return (
    <>
      <Field
        id={`${prefix}-format`}
        label="How the games are drawn"
        hint={SOCIAL_FORMATS.find((option) => option.value === format)?.rule}
        error={error("format")}
      >
        {(control) => (
          <Select {...control} name="format" value={format} onChange={(event) => setFormat(event.target.value as SocialFormat)}>
            {SOCIAL_FORMATS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </Field>

      {format === "UpAndDownTheRiver" && (
        <ChoiceGroup
          name="riverStart"
          legend="Round 1"
          value={riverStart}
          onChange={setRiverStart}
          choices={RIVER_STARTS.map(({ value, label }) => ({ value, label }))}
          hint={RIVER_STARTS.find((option) => option.value === riverStart)?.rule}
          error={error("riverStart")}
        />
      )}

      <ChoiceGroup
        name="singles"
        legend="Singles"
        value={singles}
        onChange={onSingles}
        choices={SOCIAL_SINGLES.map(({ value, label }) => ({ value, label }))}
        hint={SOCIAL_SINGLES.find((option) => option.value === singles)?.rule}
        error={error("singles")}
      />
    </>
  );
}

export function AudienceFields({
  start,
  editing,
  error,
}: {
  start: { minLevel: number | null; maxLevel: number | null; gender: SocialGender | null; invitationOnly: boolean };
  editing: boolean;
  error: FieldError;
}): ReactNode {
  const [gender, setGender] = useState<"" | SocialGender>(start.gender ?? "");
  const [invitationOnly, setInvitationOnly] = useState(start.invitationOnly);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1.5 text-sm font-medium">Who it&apos;s for</legend>
      <div className="flex gap-4">
        <LevelField id="social-min-level" name="minLevel" label="From level" start={start.minLevel} error={error} />
        <LevelField id="social-max-level" name="maxLevel" label="To level" start={start.maxLevel} error={error} />
      </div>
      <p className="text-sm text-fg-muted">
        Levels go from 1 to 5, and 5 is the strongest. Pick both ends, or leave both at Any. A player with no level can&apos;t reply to a
        social for some levels only.
      </p>
      <ChoiceGroup
        name="gender"
        legend="For"
        value={gender}
        onChange={setGender}
        choices={SOCIAL_GENDERS.map(({ value, label }) => ({ value, label }))}
        hint={gender === "" ? undefined : "Someone whose gender isn't set can still reply, and you'll see it's not set."}
        error={error("gender")}
      />
      <label className="flex items-start gap-3 rounded-md border border-border p-3">
        <input
          type="checkbox"
          name="invitationOnly"
          checked={invitationOnly}
          onChange={(event) => setInvitationOnly(event.target.checked)}
          className="mt-1 size-5 accent-[var(--color-accent)]"
        />
        <span>
          <span className="block font-medium">Invitation only</span>
          <span className="block text-sm text-fg-muted">
            Only the members you invite see it and can reply, whatever their level or gender. You invite them from its page.
          </span>
          {/* Turned on, the API takes those not invited off the weeks still to come. */}
          {editing && invitationOnly && !start.invitationOnly && (
            <span className="mt-1 block text-sm font-medium">Anyone not invited comes off the weeks still to come.</span>
          )}
        </span>
      </label>
    </fieldset>
  );
}

function LevelField({
  id,
  name,
  label,
  start,
  error,
}: {
  id: string;
  name: "minLevel" | "maxLevel";
  label: string;
  start: number | null;
  error: FieldError;
}): ReactNode {
  const [level, setLevel] = useState(start === null ? "" : String(start));
  return (
    <Field id={id} label={label} error={error(name)}>
      {(control) => (
        <Select {...control} name={name} value={level} onChange={(event) => setLevel(event.target.value)}>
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

export function ScoringFields({
  start,
  editing,
  error,
}: {
  start: { keepScores: boolean; ratingWeight: SocialRatingWeight; drawsUseSocialRating: boolean };
  editing: boolean;
  error: FieldError;
}): ReactNode {
  const [keepScores, setKeepScores] = useState(start.keepScores);
  const [ratingWeight, setRatingWeight] = useState<SocialRatingWeight>(start.ratingWeight);
  const [drawsUseSocialRating, setDrawsUseSocialRating] = useState(start.drawsUseSocialRating);
  return (
    <>
      <Checkbox
        name="keepScores"
        checked={keepScores}
        onChange={(event) => setKeepScores(event.target.checked)}
        label="Keep scores"
        hint="Each game takes a score, in games per side, like 6–4."
      />
      {error("keepScores") && <p className="text-sm font-medium text-danger">{error("keepScores")}</p>}
      {keepScores ? (
        <>
          <ChoiceGroup
            name="ratingWeight"
            legend="How much its games count toward ratings"
            value={ratingWeight}
            onChange={setRatingWeight}
            choices={SOCIAL_RATING_WEIGHTS.map(({ value, label }) => ({ value, label }))}
            hint={[
              SOCIAL_RATING_WEIGHTS.find((option) => option.value === ratingWeight)?.rule,
              editing && "A change reaches its past games too.",
            ]
              .filter(Boolean)
              .join(" ")}
            error={error("ratingWeight")}
          />
          <Checkbox
            name="drawsUseSocialRating"
            checked={drawsUseSocialRating}
            onChange={(event) => setDrawsUseSocialRating(event.target.checked)}
            label="Draw by this social's own ratings"
            hint="We work them out each night from its scores alone. Anyone with fewer than 10 games here goes by the club's rating or their level."
          />
        </>
      ) : (
        // Hidden without scores, and kept as they were for when they're kept again.
        <>
          <input type="hidden" name="ratingWeight" value={ratingWeight} />
          {drawsUseSocialRating && <input type="hidden" name="drawsUseSocialRating" value="on" />}
        </>
      )}
    </>
  );
}

export function WeekNoteField({ start, error }: { start: string; error: FieldError }): ReactNode {
  const [note, setNote] = useState(start);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="week-note" className="text-sm font-medium">
        Note for this week (optional)
      </label>
      <textarea
        id="week-note"
        name="note"
        rows={3}
        maxLength={SOCIAL_LIMITS.note}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        aria-describedby={cx("week-note-hint", error("note") && "week-note-error") || undefined}
        aria-invalid={error("note") ? true : undefined}
        className={cx(controlClasses, "py-2")}
      />
      <p id="week-note-hint" className="text-sm text-fg-muted">
        Members see it with the week: which courts, say, or anything different.
      </p>
      {error("note") && (
        <p id="week-note-error" className="text-sm font-medium text-danger">
          {error("note")}
        </p>
      )}
    </div>
  );
}
