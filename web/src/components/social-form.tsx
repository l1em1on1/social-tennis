"use client";

import { useActionState, useState } from "react";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field, Input, controlClasses } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { createSocial, type SocialFormState, updateSocial, updateSocialWeek } from "@/lib/actions";
import { cx } from "@/lib/cx";
import {
  RIVER_STARTS,
  SOCIAL_FORMATS,
  SOCIAL_GENDERS,
  SOCIAL_LIMITS,
  SOCIAL_SINGLES,
  roundsIn,
  type RiverStart,
  type SocialFormat,
  type SocialGender,
  type SocialSingles,
} from "@/lib/social";
import { WEEKDAYS, hhmm, type Weekday } from "@/lib/times";

const LEVELS = [1, 2, 3, 4, 5];

/** What a week sets for itself (#15), as the API gives it: numbers may come as text. */
export interface SocialWeekSettings {
  startTime: string;
  endTime: string;
  courts: number | string;
  /** The courts' names (#120), court 1's first: an empty one for a court with no name. */
  courtNames?: string[];
  format: SocialFormat;
  riverStart: RiverStart | null;
  singles: SocialSingles;
}

/** A Social's settings (#15): the week's, and the rest that's the Social's alone. */
export interface SocialSettings extends SocialWeekSettings {
  name: string;
  weekday: Weekday;
  roundMinutes: number | string;
  minLevel: number | string | null;
  maxLevel: number | string | null;
  gender: SocialGender | null;
  keepScores: boolean;
}

type SocialFormProps =
  /** A new Social for the Club. */
  | { mode: "create"; clubId: string }
  /** A Social's settings, changed for every week still to come. */
  | { mode: "edit"; socialId: string; social: SocialSettings }
  /** One week, changed for that week alone, with a note; `roundMinutes` is how long it must last at least. */
  | { mode: "week"; socialId: string; date: string; week: SocialWeekSettings & { note: string | null }; roundMinutes: number };

const initialState: SocialFormState = { errors: {} };

const NEW_SOCIAL: SocialSettings = {
  name: "",
  // Picked by the manager: there's no day a social is usually on.
  weekday: "" as Weekday,
  startTime: "19:00",
  endTime: "21:00",
  roundMinutes: 30,
  courts: 2,
  format: "FullRedraw",
  riverStart: null,
  singles: "None",
  minLevel: null,
  maxLevel: null,
  gender: null,
  keepScores: false,
};

/**
 * A Social's form (#15, ADR-0038), as the League setup form is built (wireframe M2): every field controlled, the API's
 * messages beside the fields they name, and what the API would refuse not offered. It creates a Social, changes its
 * settings (its weekday stays: each week is a date on it), or changes one week: its times, courts, format, singles and
 * a note. Round 1's start shows only for up and down the river, and a summary says what a week makes.
 */
export function SocialForm(props: SocialFormProps) {
  const action = props.mode === "create" ? createSocial : props.mode === "edit" ? updateSocial : updateSocialWeek;
  const [state, formAction] = useActionState(action, initialState);
  const start: SocialSettings =
    props.mode === "create"
      ? NEW_SOCIAL
      : props.mode === "edit"
        ? props.social
        : { ...NEW_SOCIAL, ...props.week, roundMinutes: props.roundMinutes };
  // Controlled, every one: React resets a form's uncontrolled fields when its action finishes, which would wipe them on a refusal.
  const [name, setName] = useState(start.name);
  const [weekday, setWeekday] = useState<Weekday | "">(start.weekday);
  const [startTime, setStartTime] = useState(hhmm(start.startTime));
  const [endTime, setEndTime] = useState(hhmm(start.endTime));
  const [roundMinutes, setRoundMinutes] = useState(String(Number(start.roundMinutes)));
  const [courts, setCourts] = useState(String(Number(start.courts)));
  // Kept for every court typed, so fewer courts and then more again gives the names back.
  const [courtNames, setCourtNames] = useState<string[]>(start.courtNames ?? []);
  const [format, setFormat] = useState<SocialFormat>(start.format);
  const [riverStart, setRiverStart] = useState<RiverStart>(start.riverStart ?? "ByLevel");
  const [singles, setSingles] = useState<SocialSingles>(start.singles);
  const [minLevel, setMinLevel] = useState(start.minLevel === null ? "" : String(Number(start.minLevel)));
  const [maxLevel, setMaxLevel] = useState(start.maxLevel === null ? "" : String(Number(start.maxLevel)));
  const [gender, setGender] = useState<"" | SocialGender>(start.gender ?? "");
  const [keepScores, setKeepScores] = useState(start.keepScores);
  const [note, setNote] = useState(props.mode === "week" ? (props.week.note ?? "") : "");

  const error = (field: string) => state.errors[field]?.join(" ");
  const refused = Object.values(state.errors).some((messages) => messages.length > 0);
  const social = props.mode !== "week";
  const prefix = props.mode === "week" ? "week" : "social";

  // What a week makes (#16): rounds are its length over the round's, and places courts × 4, or × 2 for singles only.
  const round = Number(roundMinutes);
  const rounds = roundsIn(startTime, endTime, round);
  const places = Number(courts) * (singles === "Only" ? 2 : 4);
  // A name for each court there is, as many as the API takes: none while the number isn't one yet.
  const named = Number.isInteger(Number(courts)) ? Math.min(Math.max(Number(courts), 0), SOCIAL_LIMITS.courts.max) : 0;
  const nameCourt = (index: number, name: string) =>
    setCourtNames((names) => Array.from({ length: Math.max(names.length, index + 1) }, (_, i) => (i === index ? name : (names[i] ?? ""))));

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {props.mode === "create" && <input type="hidden" name="clubId" value={props.clubId} />}
      {props.mode !== "create" && <input type="hidden" name="socialId" value={props.socialId} />}
      {props.mode === "week" && <input type="hidden" name="date" value={props.date} />}

      {refused && (
        <ErrorState
          title={props.mode === "create" ? "That social wasn't created" : "That didn't save"}
          description={error("form") ?? "Fix the fields marked below and try again."}
        />
      )}

      {social && (
        <Field id={`${prefix}-name`} label="Name" hint="As members will see it." error={error("name")}>
          {(control) => (
            <Input
              {...control}
              name="name"
              required
              maxLength={SOCIAL_LIMITS.name}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
      )}

      {props.mode === "create" && (
        <Field
          id="social-weekday"
          label="Day"
          hint="It's played every week on this day, which can't change later."
          error={error("weekday")}
        >
          {(control) => (
            <Select {...control} name="weekday" required value={weekday} onChange={(event) => setWeekday(event.target.value as Weekday)}>
              <option value="" disabled>
                Pick a day…
              </option>
              {WEEKDAYS.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <div className="flex flex-col gap-4 sm:flex-row">
        <Field id={`${prefix}-start`} label="Starts" error={error("startTime")}>
          {(control) => (
            <Input
              {...control}
              name="startTime"
              type="time"
              required
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            />
          )}
        </Field>
        <Field id={`${prefix}-end`} label="Ends" error={error("endTime")}>
          {(control) => (
            <Input {...control} name="endTime" type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} />
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        {social && (
          <Field id="social-round" label="Round (minutes)" hint="How long each round of the draw lasts." error={error("roundMinutes")}>
            {(control) => (
              <Input
                {...control}
                name="roundMinutes"
                type="number"
                inputMode="numeric"
                min={SOCIAL_LIMITS.roundMinutes.min}
                max={SOCIAL_LIMITS.roundMinutes.max}
                step={1}
                required
                value={roundMinutes}
                onChange={(event) => setRoundMinutes(event.target.value)}
                className="w-24"
              />
            )}
          </Field>
        )}
        <Field
          id={`${prefix}-courts`}
          label="Courts"
          hint={social ? "The usual number. You can change any week's, up to its start." : undefined}
          error={error("courts")}
        >
          {(control) => (
            <Input
              {...control}
              name="courts"
              type="number"
              inputMode="numeric"
              min={SOCIAL_LIMITS.courts.min}
              max={SOCIAL_LIMITS.courts.max}
              step={1}
              required
              value={courts}
              onChange={(event) => setCourts(event.target.value)}
              className="w-24"
            />
          )}
        </Field>
      </div>

      {named > 0 && (
        <fieldset className="flex flex-col gap-3" aria-describedby={`${prefix}-court-names-hint`}>
          <legend className="mb-1.5 text-sm font-medium">Court names (optional)</legend>
          <p id={`${prefix}-court-names-hint`} className="-mt-1.5 text-sm text-fg-muted">
            {social
              ? "Members see them in the draw. Court 1 is the top court, and a singles court comes after the doubles. You can change any week's."
              : "Members see them in this week's draw. Court 1 is the top court, and a singles court comes after the doubles."}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: named }, (_, index) => (
              <Field key={index} id={`${prefix}-court-name-${index + 1}`} label={`Court ${index + 1}`}>
                {(control) => (
                  <Input
                    {...control}
                    name="courtNames"
                    maxLength={SOCIAL_LIMITS.courtName}
                    autoComplete="off"
                    aria-invalid={error("courtNames") ? true : undefined}
                    aria-describedby={error("courtNames") ? `${prefix}-court-names-error` : undefined}
                    value={courtNames[index] ?? ""}
                    onChange={(event) => nameCourt(index, event.target.value)}
                  />
                )}
              </Field>
            ))}
          </div>
          {error("courtNames") && (
            <p id={`${prefix}-court-names-error`} className="text-sm font-medium text-danger">
              {error("courtNames")}
            </p>
          )}
        </fieldset>
      )}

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
        onChange={setSingles}
        choices={SOCIAL_SINGLES.map(({ value, label }) => ({ value, label }))}
        hint={SOCIAL_SINGLES.find((option) => option.value === singles)?.rule}
        error={error("singles")}
      />

      {social && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1.5 text-sm font-medium">Who it&apos;s for</legend>
          <div className="flex gap-4">
            <Field id="social-min-level" label="From level" error={error("minLevel")}>
              {(control) => (
                <Select {...control} name="minLevel" value={minLevel} onChange={(event) => setMinLevel(event.target.value)}>
                  <option value="">Any</option>
                  {LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field id="social-max-level" label="To level" error={error("maxLevel")}>
              {(control) => (
                <Select {...control} name="maxLevel" value={maxLevel} onChange={(event) => setMaxLevel(event.target.value)}>
                  <option value="">Any</option>
                  {LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <p className="text-sm text-fg-muted">
            Levels go from 1 to 5, and 5 is the strongest. Pick both ends, or leave both at Any. A player with no level can&apos;t reply to
            a social for some levels only.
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
        </fieldset>
      )}

      {social && (
        <label className="flex items-start gap-3 rounded-md border border-border p-3">
          <input
            type="checkbox"
            name="keepScores"
            checked={keepScores}
            onChange={(event) => setKeepScores(event.target.checked)}
            className="mt-1 size-5 accent-[var(--color-accent)]"
          />
          <span>
            <span className="block font-medium">Keep scores</span>
            <span className="block text-sm text-fg-muted">Each game takes a score, in games per side, like 6–4.</span>
          </span>
        </label>
      )}
      {error("keepScores") && <p className="text-sm font-medium text-danger">{error("keepScores")}</p>}

      {props.mode === "week" && (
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
      )}

      {rounds > 0 && Number(courts) > 0 && (
        <p className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          <strong>{props.mode === "week" ? "This week:" : "Each week:"}</strong> {rounds} {rounds === 1 ? "round" : "rounds"} of {round}{" "}
          minutes, on {Number(courts)} {Number(courts) === 1 ? "court" : "courts"}, for up to {places} players.
        </p>
      )}

      {props.mode === "edit" && (
        <p className="text-sm text-fg-muted">
          Changes reach every week still to come, except what a week changed for itself. Weeks already played keep what they had.
        </p>
      )}
      {props.mode === "week" && (
        <p className="text-sm text-fg-muted">
          Only this week changes. Set anything back to the social&apos;s, and it follows the social again.
        </p>
      )}

      <SubmitButton fullWidth pendingLabel={props.mode === "create" ? "Creating…" : "Saving…"}>
        {props.mode === "create" ? "Create social" : props.mode === "edit" ? "Save the settings" : "Save this week"}
      </SubmitButton>
      {props.mode === "create" && (
        <p className="text-sm text-fg-muted">The day can&apos;t change after the social is created. Everything else can.</p>
      )}
    </form>
  );
}
