"use client";

import { useActionState, useState, type ReactNode } from "react";
import { LevelRangeFields } from "@/components/level-range-fields";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/text-area-field";
import { saveCoachingSession } from "@/lib/actions/coaching";
import { COACHING_AUDIENCES, COACHING_LIMITS, type CoachingAudience, type ManagedSession } from "@/lib/coaching";
import { keepEntries } from "@/lib/keep-entries";
import { WEEKDAYS, hhmm, type Weekday } from "@/lib/times";
import { audienceWords, manageCoachingWords } from "@/words/coaching";

const { form: words } = manageCoachingWords;
const { session: fields } = words;

type Details = Omit<ManagedSession, "id" | "weeks">;

const NEW_SESSION: Details = {
  name: "",
  audience: "Adults",
  weekday: "Monday",
  startTime: "18:00",
  endTime: "19:00",
  places: null,
  note: null,
  minLevel: null,
  maxLevel: null,
  takesReplies: true,
};

export function CoachingSessionForm({ clubId, session }: { clubId: string; session?: ManagedSession }): ReactNode {
  const [state, action] = useActionState(saveCoachingSession, { errors: {} });
  const start = session ?? NEW_SESSION;
  // Controlled, every one: React resets a form's uncontrolled fields when its action finishes, which would wipe them on a refusal.
  const [name, setName] = useState(start.name);
  const [audience, setAudience] = useState<CoachingAudience>(start.audience);
  const [weekday, setWeekday] = useState<Weekday>(start.weekday);
  const [startTime, setStartTime] = useState(hhmm(start.startTime));
  const [endTime, setEndTime] = useState(hhmm(start.endTime));
  const [places, setPlaces] = useState(start.places?.toString() ?? "");
  const [takesReplies, setTakesReplies] = useState(start.takesReplies);
  const [note, setNote] = useState(start.note ?? "");
  const error = (field: string): string | undefined => state.errors[field]?.join(" ");
  const refused = Object.keys(state.errors).length > 0;

  return (
    <form action={action} onReset={keepEntries} className="flex flex-col gap-5">
      <input type="hidden" name="clubId" value={clubId} />
      {session && <input type="hidden" name="sessionId" value={session.id} />}
      {refused && <ErrorState title={words.refusedTitle} description={error("form") ?? words.refused} />}
      <Field id="session-name" {...fields.name} error={error("name")}>
        {(control) => (
          <Input
            {...control}
            name="name"
            required
            maxLength={COACHING_LIMITS.name}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <Field id="session-audience" {...fields.audience}>
        {(control) => (
          <Select {...control} name="audience" value={audience} onChange={(event) => setAudience(event.target.value as CoachingAudience)}>
            {COACHING_AUDIENCES.map((offered) => (
              <option key={offered} value={offered}>
                {audienceWords[offered]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field id="session-weekday" {...fields.weekday} error={error("weekday")}>
        {(control) => (
          <Select {...control} name="weekday" value={weekday} onChange={(event) => setWeekday(event.target.value as Weekday)}>
            {WEEKDAYS.map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="flex flex-col gap-4 sm:flex-row">
        <Field id="session-start" {...fields.startTime} error={error("startTime")}>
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
        <Field id="session-end" {...fields.endTime} error={error("endTime")}>
          {(control) => (
            <Input {...control} name="endTime" type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} />
          )}
        </Field>
      </div>
      <LevelRangeFields prefix="session" start={start} noLevel={fields.levels.noLevel} error={error} />
      <Checkbox
        name="takesReplies"
        checked={takesReplies}
        onChange={(event) => setTakesReplies(event.target.checked)}
        {...fields.takesReplies}
      />
      {takesReplies || error("places") ? (
        <Field id="session-places" {...fields.places} error={error("places")}>
          {(control) => (
            <Input
              {...control}
              name="places"
              type="number"
              inputMode="numeric"
              min={1}
              max={COACHING_LIMITS.places}
              value={places}
              onChange={(event) => setPlaces(event.target.value)}
              className="w-24"
            />
          )}
        </Field>
      ) : (
        // Sent still, for when replies come back. The browser won't submit a form whose undisplayed field is wrong, and can't say why.
        <input type="hidden" name="places" value={places} />
      )}
      <TextAreaField
        id="session-note"
        {...fields.note}
        error={error("note")}
        name="note"
        maxLength={COACHING_LIMITS.note}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <SubmitButton fullWidth pendingLabel={words.pending}>
        {words.save}
      </SubmitButton>
    </form>
  );
}
