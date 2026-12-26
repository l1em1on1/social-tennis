import type { ReactNode } from "react";
import type { Metadata } from "next";
import { ManageCoachingNotice } from "@/components/manage-coaching-notice";
import { CoachingTimetable, ManagedCoaches } from "@/components/managed-coaching";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { clubHref } from "@/lib/club";
import { managedCoaching } from "@/lib/managed-coaching";
import { manageCoachingWords as words } from "@/words/coaching";

export const metadata: Metadata = { title: words.title };

export default async function ManageCoachingPage({
  params,
  searchParams,
}: PageProps<"/manage/clubs/[clubId]/coaching">): Promise<ReactNode> {
  const [{ clubId }, query] = await Promise.all([params, searchParams]);
  const { club, coaching } = await managedCoaching(clubId);
  return (
    <>
      <BackLink href={clubHref(club.id)}>{words.back}</BackLink>
      <div>
        <PageTitle>{words.title}</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
      </div>
      <ManageCoachingNotice query={query} />
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <CoachingTimetable clubId={club.id} sessions={coaching.sessions} />
        <ManagedCoaches clubId={club.id} coaches={coaching.coaches} />
      </div>
    </>
  );
}
