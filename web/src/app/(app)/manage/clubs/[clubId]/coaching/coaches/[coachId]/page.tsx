import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoachForm } from "@/components/coach-form";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { removeCoach } from "@/lib/actions/coaching";
import { manageCoachingHref } from "@/lib/coaching";
import { managedCoaching } from "@/lib/managed-coaching";
import { manageCoachingWords as words } from "@/words/coaching";

export const metadata: Metadata = { title: words.title };

export default async function CoachPage({ params }: PageProps<"/manage/clubs/[clubId]/coaching/coaches/[coachId]">): Promise<ReactNode> {
  const { clubId, coachId } = await params;
  const { club, coaching } = await managedCoaching(clubId);
  const coach = coaching.coaches.find(({ id }) => id === coachId);
  if (!coach) {
    notFound();
  }
  const { remove } = words.coach;
  return (
    <PageColumn>
      <BackLink href={manageCoachingHref(club.id)}>{words.backToCoaching}</BackLink>
      <div className="flex items-start justify-between gap-3">
        <PageTitle>{coach.name}</PageTitle>
        <RemoveSheet
          label={`${remove.word} ${coach.name}`}
          title={remove.title(coach.name)}
          action={removeCoach}
          fields={{ clubId: club.id, coachId: coach.id }}
          confirm={remove.submit}
        >
          {remove.hint}
        </RemoveSheet>
      </div>
      <CoachForm clubId={club.id} coach={coach} />
    </PageColumn>
  );
}
