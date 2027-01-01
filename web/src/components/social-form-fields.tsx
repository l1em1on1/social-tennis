import { socialFormWords as words } from "@/words/social-form";
import { clubStatsWords } from "@/words/club-stats";
import { useState, type ReactNode } from "react";
import { LevelRangeFields } from "@/components/level-range-fields";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Checkbox, Field, controlClasses } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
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
        label={words.format}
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
          legend={words.riverStart}
          value={riverStart}
          onChange={setRiverStart}
          choices={RIVER_STARTS.map(({ value, label }) => ({ value, label }))}
          hint={RIVER_STARTS.find((option) => option.value === riverStart)?.rule}
          error={error("riverStart")}
        />
      )}

      <ChoiceGroup
        name="singles"
        legend={words.singles}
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
      <legend className="mb-1.5 text-sm font-medium">{words.audience}</legend>
      <LevelRangeFields prefix="social" start={start} noLevel={words.noLevel} error={error} />
      <ChoiceGroup
        name="gender"
        legend={words.gender}
        value={gender}
        onChange={setGender}
        choices={SOCIAL_GENDERS.map(({ value, label }) => ({ value, label }))}
        hint={gender === "" ? undefined : words.genderUnset}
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
          <span className="block font-medium">{words.invitationOnly}</span>
          <span className="block text-sm text-fg-muted">
            {words.invitationHint} {clubStatsWords.invitationHint}
          </span>
          {/* Turned on, the API takes those not invited off the weeks still to come. */}
          {editing && invitationOnly && !start.invitationOnly && (
            <span className="mt-1 block text-sm font-medium">{words.uninvitedLeave}</span>
          )}
        </span>
      </label>
    </fieldset>
  );
}

export function ScoringFields({
  start,
  singlesOnly,
  editing,
  error,
}: {
  start: { keepScores: boolean; ratingWeight: SocialRatingWeight; drawsUseSocialRating: boolean; showRatingsToMembers: boolean };
  singlesOnly: boolean;
  editing: boolean;
  error: FieldError;
}): ReactNode {
  const [keepScores, setKeepScores] = useState(start.keepScores);
  const [ratingWeight, setRatingWeight] = useState<SocialRatingWeight>(start.ratingWeight);
  const [drawsUseSocialRating, setDrawsUseSocialRating] = useState(start.drawsUseSocialRating);
  const [showRatingsToMembers, setShowRatingsToMembers] = useState(start.showRatingsToMembers);
  // A social's own ratings come from doubles games alone. Singles only, it may have some from before, so what's on can be turned off.
  const offersOwnRatings = keepScores && (!singlesOnly || start.drawsUseSocialRating);
  const offersShowRatings = keepScores && (!singlesOnly || start.showRatingsToMembers);
  // What's hidden keeps its value, for when it's offered again.
  return (
    <>
      <Checkbox
        name="keepScores"
        checked={keepScores}
        onChange={(event) => setKeepScores(event.target.checked)}
        label={words.keepScores}
        hint={words.keepScoresHint}
      />
      {error("keepScores") && <p className="text-sm font-medium text-danger">{error("keepScores")}</p>}
      {keepScores ? (
        <ChoiceGroup
          name="ratingWeight"
          legend={words.ratingWeight}
          value={ratingWeight}
          onChange={setRatingWeight}
          choices={SOCIAL_RATING_WEIGHTS.map(({ value, label }) => ({ value, label }))}
          hint={[SOCIAL_RATING_WEIGHTS.find((option) => option.value === ratingWeight)?.rule, editing && words.pastGames]
            .filter(Boolean)
            .join(" ")}
          error={error("ratingWeight")}
        />
      ) : (
        <input type="hidden" name="ratingWeight" value={ratingWeight} />
      )}
      {offersOwnRatings ? (
        <Checkbox
          name="drawsUseSocialRating"
          checked={drawsUseSocialRating}
          onChange={(event) => setDrawsUseSocialRating(event.target.checked)}
          label={words.ownRatings}
          hint={words.ownRatingsHint}
        />
      ) : (
        drawsUseSocialRating && <input type="hidden" name="drawsUseSocialRating" value="on" />
      )}
      {offersShowRatings ? (
        <Checkbox
          name="showRatingsToMembers"
          checked={showRatingsToMembers}
          onChange={(event) => setShowRatingsToMembers(event.target.checked)}
          label={words.showRatings}
          hint={words.showRatingsHint}
        />
      ) : (
        showRatingsToMembers && <input type="hidden" name="showRatingsToMembers" value="on" />
      )}
    </>
  );
}

export function WeekNoteField({ start, error }: { start: string; error: FieldError }): ReactNode {
  const [note, setNote] = useState(start);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="week-note" className="text-sm font-medium">
        {words.note}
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
        {words.noteHint}
      </p>
      {error("note") && (
        <p id="week-note-error" className="text-sm font-medium text-danger">
          {error("note")}
        </p>
      )}
    </div>
  );
}
