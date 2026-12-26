import type { ReactNode } from "react";
import type { Metadata } from "next";
import { CoachingSessionForm } from "@/components/coaching-session-form";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { manageCoachingHref } from "@/lib/coaching";
import { managedCoaching } from "@/lib/managed-coaching";
import { manageCoachingWords as words } from "@/words/coaching";

export const metadata: Metadata = { title: words.session.newTitle };

export default async function NewCoachingSessionPage({
  params,
}: PageProps<"/manage/clubs/[clubId]/coaching/sessions/new">): Promise<ReactNode> {
  const { club } = await managedCoaching((await params).clubId);
  return (
    <PageColumn>
      <BackLink href={manageCoachingHref(club.id)}>{words.backToCoaching}</BackLink>
      <div>
        <PageTitle>{words.session.newTitle}</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      <p className="text-sm">{words.session.intro}</p>
      <CoachingSessionForm clubId={club.id} />
    </PageColumn>
  );
}
