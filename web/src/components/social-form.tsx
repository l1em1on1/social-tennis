"use client";

import { useActionState, useState, type ReactNode } from "react";
import { CourtPicker } from "@/components/court-picker";
import { AudienceFields, DrawFields, ScoringFields, WeekNoteField, type FieldError } from "@/components/social-form-fields";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { Note } from "@/components/ui/note";
import { createSocial, type SocialFormState, updateSocial, updateSocialWeek } from "@/lib/actions/socials";
import {
  SOCIAL_LIMITS,
  roundsIn,
  type ClubCourt,
  type CourtClash,
  type RiverStart,
  type SocialFormat,
  type SocialGender,
  type SocialRatingWeight,
  type SocialSingles,
} from "@/lib/social";
import { WEEKDAYS, hhmm, type Weekday } from "@/lib/times";

interface SocialWeekSettings {
  startTime: string;
  endTime: string;
  /** The top court first. */
  courts: readonly { id: string }[];
  format: SocialFormat;
  riverStart: RiverStart | null;
  singles: SocialSingles;
}

interface SocialSettings extends SocialWeekSettings {
  name: string;
  weekday: Weekday;
  roundMinutes: number;
  minLevel: number | null;
  maxLevel: number | null;
  gender: SocialGender | null;
  invitationOnly: boolean;
  keepScores: boolean;
  ratingWeight: SocialRatingWeight;
  /** Only for players with enough games there. */
  drawsUseSocialRating: boolean;
}

type SocialFormProps = {
  /** In number order. */
  clubCourts: readonly ClubCourt[];
  courtClashes?: readonly CourtClash[];
} & (
  | { mode: "create"; clubId: string }
  /** Changed for every week still to come. */
  | { mode: "edit"; socialId: string; social: SocialSettings }
  /**
   * Changed for that week alone; `roundMinutes` is how long it must last at
   * least.
   */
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
 * What the API would refuse isn't offered. Its weekday stays once it's created:
 * each week is a date on it.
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
  const [singles, setSingles] = useState<SocialSingles>(start.singles);

  const error: FieldError = (field) => state.errors[field]?.join(" ");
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

      <DrawFields prefix={prefix} start={start} singles={singles} onSingles={setSingles} error={error} />

      {social && (
        <>
          <AudienceFields start={start} editing={props.mode === "edit"} error={error} />
          <ScoringFields start={start} editing={props.mode === "edit"} error={error} />
        </>
      )}

      {props.mode === "week" && <WeekNoteField start={props.week.note ?? ""} error={error} />}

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
