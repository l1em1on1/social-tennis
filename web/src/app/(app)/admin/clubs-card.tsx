import { uploadWords } from "@/words/past-upload";
import { adminWords } from "@/words/admin";
import type { ReactNode } from "react";
import { ClubNameForm } from "@/components/club-name-form";
import { IconPageLink, SubmitIconButton } from "@/components/ui/icon-button";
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
            <li key={`${club.id}:${club.name}`} className="flex items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 font-medium break-words">{club.name}</span>
              <div className="-mr-2 flex shrink-0">
                <form id={`ratings-${club.id}`} className="scroll-mt-24" action={recalculateRatings}>
                  <input type="hidden" name="clubId" value={club.id} />
                  <SubmitIconButton icon="refresh" label={`${adminWords.recalculate}${adminWords.forClub(club.name)}`} />
                </form>
                <IconPageLink icon="table" label={`${uploadWords.title}${adminWords.of(club.name)}`} href={pastResultsHref(club.id)} />
                <Sheet title={adminWords.renameClub(club.name)} triggerIcon="pencil" trigger={adminWords.renameClub(club.name)}>
                  <ClubNameForm id={`club-name-${club.id}`} submitLabel={adminWords.save} club={club} />
                </Sheet>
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
