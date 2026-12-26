import type { ReactNode } from "react";
import type { Metadata } from "next";
import { CoachForm } from "@/components/coach-form";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { manageCoachingHref } from "@/lib/coaching";
import { managedCoaching } from "@/lib/managed-coaching";
import { manageCoachingWords as words } from "@/words/coaching";

export const metadata: Metadata = { title: words.coach.newTitle };

export default async function NewCoachPage({ params }: PageProps<"/manage/clubs/[clubId]/coaching/coaches/new">): Promise<ReactNode> {
  const { club } = await managedCoaching((await params).clubId);
  return (
    <PageColumn>
      <BackLink href={manageCoachingHref(club.id)}>{words.backToCoaching}</BackLink>
      <div>
        <PageTitle>{words.coach.newTitle}</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      <CoachForm clubId={club.id} />
    </PageColumn>
  );
}
