import { uploadWords } from "@/words/past-upload";
import { adminWords } from "@/words/admin";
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
    <Card title={adminWords.clubs}>
      {clubs.length === 0 ? (
        <EmptyState title={adminWords.noClubs} description={adminWords.createHint} />
      ) : (
        <ul className="-my-2 divide-y divide-border">
          {clubs.map((club) => (
            // Keyed by the name too: a rename remounts the row, so its sheet starts closed with the new name.
            <li key={`${club.id}:${club.name}`} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:gap-3 lg:py-2">
              <span className="min-w-0 flex-1 font-medium break-words">{club.name}</span>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={pastResultsHref(club.id)} variant="secondary">
                  {uploadWords.title}
                  <span className="sr-only">{adminWords.of(club.name)}</span>
                </ButtonLink>
                <Sheet
                  title={adminWords.renameClub(club.name)}
                  trigger={
                    <>
                      {adminWords.rename}
                      <span className="sr-only"> {club.name}</span>
                    </>
                  }
                >
                  <ClubNameForm id={`club-name-${club.id}`} submitLabel={adminWords.save} club={club} />
                </Sheet>
                <form id={`ratings-${club.id}`} className="scroll-mt-24" action={recalculateRatings}>
                  <input type="hidden" name="clubId" value={club.id} />
                  <SubmitButton variant="secondary" pendingLabel={adminWords.recalculating}>
                    {adminWords.recalculate}
                    <span className="sr-only">{adminWords.forClub(club.name)}</span>
                  </SubmitButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Keyed by the count: creating a Club remounts the sheet, so it starts empty next time. */}
      <div className="mt-4" key={clubs.length}>
        <Sheet title={adminWords.create} trigger={adminWords.create}>
          <ClubNameForm id="new-club-name" submitLabel={adminWords.submit} />
        </Sheet>
      </div>
    </Card>
  );
}
