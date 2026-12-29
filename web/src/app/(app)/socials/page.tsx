import { socialWords as words } from "@/words/socials";
import type { ReactNode } from "react";
import { navigationWords } from "@/words/navigation";
import type { Metadata } from "next";
import { SocialsAtClub } from "@/components/socials-at-club";
import { LinkRow } from "@/components/ui/link-row";
import { EmptyState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { COACHING } from "@/lib/coaching";
import { readMemberSocials } from "@/lib/member-socials";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { Card } from "@/components/ui/card";
import { coachingWords } from "@/words/coaching";

export const metadata: Metadata = { title: navigationWords.socials };

const heading = <PageTitle>{navigationWords.socials}</PageTitle>;

/**
 * Unlike Leagues, it's all the member's Players at once, as each week answers
 * for them all (`yourPlayers`).
 */
export default async function SocialsPage(): Promise<ReactNode> {
  const [viewer, api] = await Promise.all([getViewer(), apiWithSession()]);

  if (viewer.players.length === 0) {
    return (
      <>
        {heading}
        <EmptyState {...words.noPlayer} />
      </>
    );
  }

  if (!viewer.players.some((player) => player.clubs.some((club) => club.approved))) {
    return (
      <>
        {heading}
        <EmptyState {...words.noClub} />
      </>
    );
  }

  const [read, { data: coaching }] = await Promise.all([readMemberSocials(api), api.GET("/coaching")]);
  if (!read) {
    throw new Error("GET /socials failed");
  }

  return (
    <>
      {heading}
      {read.map((club) => (
        <SocialsAtClub key={club.id} club={club} socials={club.socials} />
      ))}
      {coaching && coaching.clubs.length > 0 && (
        <Card>
          <ul>
            <LinkRow href={COACHING} title={coachingWords.link.title}>
              {coachingWords.link.description}
            </LinkRow>
          </ul>
        </Card>
      )}
    </>
  );
}
