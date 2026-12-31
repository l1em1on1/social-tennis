import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoachingSessionForm } from "@/components/coaching-session-form";
import { ManageCoachingNotice } from "@/components/manage-coaching-notice";
import { ManagedCoachingWeeks } from "@/components/managed-coaching-weeks";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { removeCoachingSession } from "@/lib/actions/coaching";
import { apiWithSession } from "@/lib/api/server";
import { manageCoachingHref } from "@/lib/coaching";
import { managedCoaching } from "@/lib/managed-coaching";
import { coachingWords, manageCoachingWords as words } from "@/words/coaching";

export const metadata: Metadata = { title: words.title };

export default async function CoachingSessionPage({
  params,
  searchParams,
}: PageProps<"/manage/clubs/[clubId]/coaching/sessions/[sessionId]">): Promise<ReactNode> {
  const [{ clubId, sessionId }, query] = await Promise.all([params, searchParams]);
  const { club, coaching } = await managedCoaching(clubId);
  const session = coaching.sessions.find(({ id }) => id === sessionId);
  if (!session) {
    notFound();
  }
  const api = await apiWithSession();
  const { data: others } = await api.GET("/clubs/{clubId}/coaching/sessions/{sessionId}/other-replies", {
    params: { path: { clubId: club.id, sessionId: session.id } },
  });
  if (!others) {
    throw new Error(`GET /clubs/${club.id}/coaching/sessions/${session.id}/other-replies failed`);
  }
  const { remove } = words.session;
  return (
    <>
      <BackLink href={manageCoachingHref(club.id)}>{words.backToCoaching}</BackLink>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <PageTitle>{session.name}</PageTitle>
          <p className="text-fg-muted">{coachingWords.when(session.weekday, session.startTime, session.endTime)}</p>
        </div>
        <RemoveSheet
          label={`${remove.word} ${session.name}`}
          title={remove.title(session.name)}
          action={removeCoachingSession}
          fields={{ clubId: club.id, sessionId: session.id }}
          confirm={remove.submit}
        >
          {remove.hint}
        </RemoveSheet>
      </div>
      <ManageCoachingNotice query={query} />
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <ManagedCoachingWeeks clubId={club.id} session={session} others={others.weeks} />
        <Card title={words.session.detailsTitle}>
          <CoachingSessionForm clubId={club.id} session={session} />
        </Card>
      </div>
    </>
  );
}
