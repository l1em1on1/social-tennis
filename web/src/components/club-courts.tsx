import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addClubCourt, updateClubCourt } from "@/lib/actions";
import { COURT_NUMBERS, COURT_SURFACES, courtName, describeCourt, type ClubCourt } from "@/lib/social";

/**
 * A court's form (#352): its number at the Club, its surface and its lights, and, for one there is, whether it's
 * closed. A new court is open. The API says what's wrong, and Manage shows it at the top.
 */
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
      {court && (
        <label className="flex items-start gap-3 rounded-md border border-border p-3">
          <input type="checkbox" name="disabled" defaultChecked={court.disabled} className="mt-1 size-5 accent-[var(--color-accent)]" />
          <span>
            <span className="block font-medium">Closed</span>
            <span className="block text-sm text-fg-muted">
              Socials can&apos;t pick it, and their weeks still to start play without it. Weeks under way or played keep it.
            </span>
          </span>
        </label>
      )}
      <SubmitButton fullWidth pendingLabel="Saving…">
        {court ? "Save" : "Add the court"}
        {court && <span className="sr-only"> {courtName(court.number)}</span>}
      </SubmitButton>
    </form>
  );
}

/**
 * A Club's courts on Manage (#352), for its managers: each by number, its surface and lights ("Court 6 · Astro ·
 * Lights"), and whether it's closed. They add one, change one, or close it while it can't be played on and open it
 * again. None is deleted: one gone for good stays closed, so the weeks played on it still show it. Its Socials pick
 * theirs from these.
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
                <span className={court.disabled ? "text-fg-muted" : undefined}>{describeCourt(court)}</span>
                {court.disabled && <Badge tone="warning">Closed</Badge>}
              </span>
              <Sheet title={courtName(court.number)} triggerIcon="pencil" trigger={`Change ${courtName(court.number)}`}>
                <CourtForm clubId={club.id} court={court} />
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
