import type { ReactNode } from "react";
import { ClubNameForm } from "@/components/club-name-form";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { recalculateRatings } from "@/lib/actions/admin";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/states";
import { pastResultsHref } from "@/lib/admin-href";

export function ClubsCard({ clubs }: { clubs: { id: string; name: string }[] }): ReactNode {
  return (
    <Card title="Clubs">
      {clubs.length === 0 ? (
        <EmptyState title="No clubs yet" description="Create the club so players can ask to join it." />
      ) : (
        <ul className="-my-2 divide-y divide-border">
          {clubs.map((club) => (
            // Keyed by the name too: a rename remounts the row, so its sheet starts closed with the new name.
            <li key={`${club.id}:${club.name}`} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:gap-3 lg:py-2">
              <span className="min-w-0 flex-1 font-medium break-words">{club.name}</span>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={pastResultsHref(club.id)} variant="secondary">
                  Past results<span className="sr-only"> of {club.name}</span>
                </ButtonLink>
                <Sheet
                  title={`Rename ${club.name}`}
                  trigger={
                    <>
                      Rename<span className="sr-only"> {club.name}</span>
                    </>
                  }
                >
                  <ClubNameForm id={`club-name-${club.id}`} submitLabel="Save name" club={club} />
                </Sheet>
                <form id={`ratings-${club.id}`} className="scroll-mt-24" action={recalculateRatings}>
                  <input type="hidden" name="clubId" value={club.id} />
                  <SubmitButton variant="secondary" pendingLabel="Recalculating…">
                    Recalculate ratings<span className="sr-only"> for {club.name}</span>
                  </SubmitButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Keyed by the count: creating a Club remounts the sheet, so it starts empty next time. */}
      <div className="mt-4" key={clubs.length}>
        <Sheet title="Create a club" trigger="Create a club">
          <ClubNameForm id="new-club-name" submitLabel="Create club" />
        </Sheet>
      </div>
    </Card>
  );
}
