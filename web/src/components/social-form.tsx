"use client";

import { useActionState, useState, type ReactNode } from "react";
import { CourtPicker } from "@/components/court-picker";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Checkbox, Field, Input, controlClasses } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { Note } from "@/components/ui/note";
import { createSocial, type SocialFormState, updateSocial, updateSocialWeek } from "@/lib/actions/socials";
import { cx } from "@/lib/cx";
import {
  RIVER_STARTS,
  SOCIAL_FORMATS,
  SOCIAL_GENDERS,
  SOCIAL_LIMITS,
  SOCIAL_RATING_WEIGHTS,
  SOCIAL_SINGLES,
  roundsIn,
  type ClubCourt,
  type CourtClash,
  type RiverStart,
  type SocialFormat,
  type SocialGender,
  type SocialRatingWeight,
  type SocialSingles,
} from "@/lib/social";
import { LEVELS } from "@/lib/club";
import { WEEKDAYS, hhmm, type Weekday } from "@/lib/times";

/** What a week sets for itself, as the API gives it. */
interface SocialWeekSettings {
  startTime: string;
  endTime: string;
  /** The courts it picks, the top court first. */
  courts: readonly { id: string }[];
  format: SocialFormat;
  riverStart: RiverStart | null;
  singles: SocialSingles;
}

/** A Social's settings: the week's, and the rest that's the Social's alone. */
interface SocialSettings extends SocialWeekSettings {
  name: string;
  weekday: Weekday;
  roundMinutes: number;
  minLevel: number | null;
  maxLevel: number | null;
  gender: SocialGender | null;
  /** Only the members its managers invite see it and reply, whatever its limits. */
  invitationOnly: boolean;
  keepScores: boolean;
  ratingWeight: SocialRatingWeight;
  /** Its draws go by its own rating, for whoever has enough games there. */
  drawsUseSocialRating: boolean;
}

type SocialFormProps = {
  /** The Club's courts, in number order, to pick from. */
  clubCourts: readonly ClubCourt[];
  /** The courts the Club's other Socials have at the same time as a Social's, or a week's: a heads-up beside each picked. */
  courtClashes?: readonly CourtClash[];
} &
  /** A new Social for the Club. */
  (
    | { mode: "create"; clubId: string }
    /** A Social's settings, changed for every week still to come. */
    | { mode: "edit"; socialId: string; social: SocialSettings }
    /** One week, changed for that week alone, with a note; `roundMinutes` is how long it must last at least. */
    | { mode: "week"; socialId: string; date: string; week: SocialWeekSettings & { note: string | null }; roundMinutes: number }
  );

const initialState: SocialFormState = { errors: {} };

const NEW_SOCIAL: SocialSettings = {
  name: "",
  // Picked by the manager: there's no day a social is usually on.
  weekday: "" as Weekday,
  startTime: "19:00",
  endTime: "21:00",
  roundMinutes: 30,
  // Picked by the manager from the Club's.
  courts: [],
  format: "FullRedraw",
  riverStart: null,
  singles: "None",
  minLevel: null,
  maxLevel: null,
  gender: null,
  invitationOnly: false,
  keepScores: false,
  // Social games are shorter than a league game.
  ratingWeight: "Half",
  drawsUseSocialRating: false,
};

/**
 * A Social's form, as the League setup form is built: every field controlled, the API's
 * messages beside the fields they name, and what the API would refuse not offered. It creates a Social, changes its
 * settings (its weekday stays: each week is a date on it), or changes one week: its times, courts, format, singles
 * and a note. Round 1's start shows only for up and down the river, and a summary says what a week makes.
 */
export function SocialForm(props: SocialFormProps): ReactNode {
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
  const [roundMinutes, setRoundMinutes] = useState(String(start.roundMinutes));
  const [courtIds, setCourtIds] = useState<string[]>(start.courts.map((court) => court.id));
  const [format, setFormat] = useState<SocialFormat>(start.format);
  const [riverStart, setRiverStart] = useState<RiverStart>(start.riverStart ?? "ByLevel");
  const [singles, setSingles] = useState<SocialSingles>(start.singles);
  const [minLevel, setMinLevel] = useState(start.minLevel === null ? "" : String(start.minLevel));
  const [maxLevel, setMaxLevel] = useState(start.maxLevel === null ? "" : String(start.maxLevel));
  const [gender, setGender] = useState<"" | SocialGender>(start.gender ?? "");
  const [invitationOnly, setInvitationOnly] = useState(start.invitationOnly);
  const [keepScores, setKeepScores] = useState(start.keepScores);
  const [ratingWeight, setRatingWeight] = useState<SocialRatingWeight>(start.ratingWeight);
  const [drawsUseSocialRating, setDrawsUseSocialRating] = useState(start.drawsUseSocialRating);
  const [note, setNote] = useState(props.mode === "week" ? (props.week.note ?? "") : "");

  /** What the API said is wrong with this field, on one line, if anything. */
  const error = (field: string): string => state.errors[field]?.join(" ");
  const refused = Object.values(state.errors).some((messages) => messages.length > 0);
  const social = props.mode !== "week";
  const prefix = props.mode === "week" ? "week" : "social";

  // What a week makes: rounds are its length over the round's, and places the courts picked × 4, or × 2 for singles
  // only, closed or not.
  const round = Number(roundMinutes);
  const rounds = roundsIn(startTime, endTime, round);
  const courts = courtIds.filter((courtId) => props.clubCourts.some((court) => court.id === courtId)).length;
  const places = courts * (singles === "Only" ? 2 : 4);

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

      <CourtPicker
        id={`${prefix}-courts`}
        courts={props.clubCourts}
        date={props.mode === "week" ? props.date : undefined}
        clashes={props.courtClashes}
        picked={courtIds}
        onChange={setCourtIds}
        hint={
          social
            ? "Played in this order: the first is the top court, and a singles court comes after the doubles. You can change any week's, up to its start."
            : "Played in this order: the first is the top court, and a singles court comes after the doubles."
        }
        error={error("courtIds")}
      />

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
              {props.mode === "edit" && invitationOnly && !start.invitationOnly && (
                <span className="mt-1 block text-sm font-medium">Anyone not invited comes off the weeks still to come.</span>
              )}
            </span>
          </label>
        </fieldset>
      )}

      {social && (
        <Checkbox
          name="keepScores"
          checked={keepScores}
          onChange={(event) => setKeepScores(event.target.checked)}
          label="Keep scores"
          hint="Each game takes a score, in games per side, like 6–4."
        />
      )}
      {error("keepScores") && <p className="text-sm font-medium text-danger">{error("keepScores")}</p>}

      {social &&
        (keepScores ? (
          <>
            <ChoiceGroup
              name="ratingWeight"
              legend="How much its games count toward ratings"
              value={ratingWeight}
              onChange={setRatingWeight}
              choices={SOCIAL_RATING_WEIGHTS.map(({ value, label }) => ({ value, label }))}
              hint={[
                SOCIAL_RATING_WEIGHTS.find((option) => option.value === ratingWeight)?.rule,
                props.mode === "edit" && "A change reaches its past games too.",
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
        ))}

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

      {rounds > 0 && courts > 0 && (
        <Note>
          <p>
            <strong>{props.mode === "week" ? "This week:" : "Each week:"}</strong> {rounds} {rounds === 1 ? "round" : "rounds"} of {round}{" "}
            minutes, on {courts} {courts === 1 ? "court" : "courts"}, for up to {places} players.
          </p>
        </Note>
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
