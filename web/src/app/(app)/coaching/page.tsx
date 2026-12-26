import type { ReactNode } from "react";
import type { Metadata } from "next";
import { CoachingAtClub } from "@/components/coaching-at-club";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";
import { coachingNotices, coachingWords } from "@/words/coaching";

export const metadata: Metadata = { title: coachingWords.title };

/** All the member's Players at once, as Socials is. */
export default async function CoachingPage({ searchParams }: PageProps<"/coaching">): Promise<ReactNode> {
  const [viewer, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const { data } = await api.GET("/coaching");
  if (!data) {
    throw new Error("GET /coaching failed");
  }
  const notice = coachingNotices.read(query);
  return (
    <>
      <BackLink href="/socials">{coachingWords.backToSocials}</BackLink>
      <PageTitle>{coachingWords.title}</PageTitle>
      {notice && <ErrorState {...notice.words} />}
      {data.clubs.length === 0 && <EmptyState {...coachingWords.none} />}
      {data.clubs.map((club) => (
        <CoachingAtClub
          key={club.id}
          club={club}
          players={viewer.players.filter((player) => player.clubs.some(({ id, approved }) => approved && id === club.id))}
        />
      ))}
    </>
  );
}
