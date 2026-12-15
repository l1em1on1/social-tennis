import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addClubCourt, addCourtClosure, removeCourtClosure, updateClubCourt, updateCourtClosure } from "@/lib/actions/clubs";
import { COURT_NUMBERS, COURT_SURFACES, courtName, describeClosure, describeCourt, type ClubCourt } from "@/lib/social";

type Closure = ClubCourt["closures"][number];

/** A court's form: its number at the Club, its surface and its lights. The API says what's wrong, and Manage shows it at the top. */
function CourtForm({ clubId, court }: { clubId: string; court?: ClubCourt }) {
  const id = `court-${court?.id ?? `new-${clubId}`}`;
  return (
    <form action={court ? updateClubCourt : addClubCourt} className="flex flex-col gap-4">
      <input type="hidden" name="clubId" value={clubId} />
      {court && <input type="hidden" name="courtId" value={court.id} />}
      <Field id={`${id}-number`} label="Number" hint="As it's numbered at the club. Each court has its own.">
        {(control) => (
          <Input
            {...control}
            name="number"
            type="number"
            inputMode="numeric"
            min={COURT_NUMBERS.min}
            max={COURT_NUMBERS.max}
            step={1}
            required
            defaultValue={court ? Number(court.number) : undefined}
            className="w-24"
          />
        )}
      </Field>
      <Field id={`${id}-surface`} label="Surface">
        {(control) => (
          <Select {...control} name="surface" defaultValue={court?.surface ?? COURT_SURFACES[0]}>
            {COURT_SURFACES.map((surface) => (
              <option key={surface} value={surface}>
                {surface}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <label className="flex items-start gap-3 rounded-md border border-border p-3">
        <input type="checkbox" name="lights" defaultChecked={court?.lights ?? false} className="mt-1 size-5 accent-[var(--color-accent)]" />
        <span>
          <span className="block font-medium">Lights</span>
          <span className="block text-sm text-fg-muted">Members see it has them.</span>
        </span>
      </label>
      <SubmitButton fullWidth pendingLabel="Saving…">
        {court ? "Save" : "Add the court"}
        {court && <span className="sr-only"> {courtName(court.number)}</span>}
      </SubmitButton>
    </form>
  );
}

/**
 * One of a court's closures, or a new one: its first day, and its last or none, with a way to remove one there is. The
 * API says what's wrong, and Manage shows it at the top.
 */
function ClosureForm({ clubId, court, closure }: { clubId: string; court: ClubCourt; closure?: Closure }) {
  const id = `closure-${closure?.id ?? `new-${court.id}`}`;
  const days = closure && describeClosure(closure);
  const which = (
    <>
      <input type="hidden" name="clubId" value={clubId} />
      <input type="hidden" name="courtId" value={court.id} />
      <input type="hidden" name="number" value={Number(court.number)} />
      {closure && <input type="hidden" name="closureId" value={closure.id} />}
    </>
  );
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
      <legend className="px-1 font-medium">{days ? `Closed ${days}` : "Close it"}</legend>
      <form action={closure ? updateCourtClosure : addCourtClosure} className="flex flex-col gap-3">
        {which}
        <Field id={`${id}-first`} label="First day">
          {(control) => <Input {...control} name="firstDay" type="date" required defaultValue={closure?.firstDay} className="w-44" />}
        </Field>
        <Field id={`${id}-last`} label="Last day" hint="Leave it empty until further notice.">
          {(control) => <Input {...control} name="lastDay" type="date" defaultValue={closure?.lastDay ?? undefined} className="w-44" />}
        </Field>
        <SubmitButton pendingLabel="Saving…">
          {days ? "Save" : `Close ${courtName(court.number)}`}
          {days && <span className="sr-only"> the closure, {days}</span>}
        </SubmitButton>
      </form>
      {days && (
        <form action={removeCourtClosure}>
          {which}
          <SubmitButton variant="secondary" fullWidth pendingLabel="Removing…">
            Remove<span className="sr-only"> the closure, {days}</span>
          </SubmitButton>
        </form>
      )}
    </fieldset>
  );
}

/**
 * When a court is closed (works, repairs), as periods of whole days: a heads-up for the Socials' managers, whose weeks
 * still play on it unless they pick another (ADR-0045). Closures over by today aren't listed.
 */
function CourtClosures({ clubId, court }: { clubId: string; court: ClubCourt }) {
  const headingId = `closures-${court.id}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 border-t border-border pt-4">
      <h4 id={headingId} className="font-semibold">
        When it&apos;s closed
      </h4>
      <p className="text-sm text-fg-muted">
        Socials&apos; managers see it as a heads-up. Their weeks still play on it unless they pick another court.
      </p>
      {court.closures.map((closure) => (
        <ClosureForm key={closure.id} clubId={clubId} court={court} closure={closure} />
      ))}
      <ClosureForm clubId={clubId} court={court} />
    </section>
  );
}

/**
 * A Club's courts on Manage, for its managers: each by number, its surface and lights ("Court 6 · Astro · Lights"),
 * and when it's closed. They add one, change one, and close it for some days or until further notice. None is
 * deleted: one gone for good is closed until further notice, so the weeks played on it still show it. Its Socials
 * pick theirs from these.
 */
export function ClubCourts({ club }: { club: { id: string; name: string; courts: readonly ClubCourt[] } }) {
  const headingId = `courts-${club.id}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="font-semibold">
        Courts ({club.courts.length})
      </h3>
      {club.courts.length === 0 ? (
        <p className="text-sm text-fg-muted">None yet. Add the club&apos;s courts, and its socials pick theirs from them.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {club.courts.map((court) => (
            <li key={court.id} className="flex min-h-11 items-center justify-between gap-3 py-1">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span>{describeCourt(court)}</span>
                {court.closures.map((closure) => (
                  <Badge key={closure.id} tone="warning">
                    Closed {describeClosure(closure)}
                  </Badge>
                ))}
              </span>
              <Sheet title={courtName(court.number)} triggerIcon="pencil" trigger={`Change ${courtName(court.number)}`}>
                <div className="flex flex-col gap-5">
                  <CourtForm clubId={club.id} court={court} />
                  <CourtClosures clubId={club.id} court={court} />
                </div>
              </Sheet>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Sheet title="Add a court" trigger="Add a court" triggerLabel={`Add a court to ${club.name}`}>
          <CourtForm clubId={club.id} />
        </Sheet>
      </div>
    </section>
  );
}
