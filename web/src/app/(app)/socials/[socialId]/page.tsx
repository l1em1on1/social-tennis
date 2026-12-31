import { socialWords as words } from "@/words/socials";
import { StatsBanner } from "@/components/stats-banner";
import type { ReactNode } from "react";
import { followWords } from "@/words/follow";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FollowPlayers } from "@/components/follow-players";
import { SocialRatingCard } from "@/components/social-rating-card";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { followSocial } from "@/lib/actions/follows";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { WEEKS_TO_COME, comingUp, describeWhen } from "@/lib/social";
import { PageTitle } from "@/components/shell/page-title";
import { socialStatsWords } from "@/words/social-week-stats";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: words.title };

/** Whoever runs it also has the way to its managers' page. */
export default async function MemberSocialPage({ params }: PageProps<"/socials/[socialId]">): Promise<ReactNode> {
  const [api, { socialId }] = await Promise.all([apiWithSession(), params]);
  if (!isId(socialId)) {
    notFound();
  }

  const { data: social, response } = await api.GET("/socials/{socialId}", { params: { path: { socialId } } });
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (!social) {
    throw new Error(`GET /socials/${socialId} failed with ${response.status}`);
  }

  // Every week to come, to pick those coming up from; and one past week, to say whether there are any.
  const weeks = (past: boolean, limit: number): Promise<{ data?: components["schemas"]["GetSocialSessionsResponse"] }> =>
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past, limit } } });
  const [{ data: toCome }, { data: played }] = await Promise.all([weeks(false, WEEKS_TO_COME), weeks(true, 1)]);
  if (!toCome || !played) {
    throw new Error(`GET /socials/${socialId}/sessions failed`);
  }

  const basePath = `/socials/${socialId}`;
  const ended = social.endedAt !== null;

  return (
    <>
      <BackLink href="/socials">{words.back}</BackLink>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{social.name}</PageTitle>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      {(social.keepScores || social.hasPastResults || played.page.total > 0) && (
        <StatsBanner href={`${basePath}/stats`}>{socialStatsWords.title}</StatsBanner>
      )}

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <SocialSettingsCard social={social} forMembers />
        <div className="flex flex-col gap-4">
          {!ended && <SocialWeeks basePath={basePath} title={words.coming} weeks={comingUp(toCome.sessions)} empty={words.noFuture} />}
          <SocialRatingCard ratings={social.yourRatings} membersSee={social.showRatingsToMembers} />
          {!ended && social.yourFollows.length > 0 && (
            <Card title={followWords.title}>
              <FollowPlayers
                players={social.yourFollows}
                named={social.yourFollows.length > 1}
                hint={followWords.hint.social}
                fields={{ socialId }}
                action={followSocial}
              />
            </Card>
          )}
        </div>
      </div>

      {played.page.total > 0 && (
        <ButtonLink href={`${basePath}/past-weeks`} variant="secondary" className="md:self-start">
          {words.past}
        </ButtonLink>
      )}
      {social.canManage && (
        <ButtonLink href={`/manage/socials/${socialId}`} variant="secondary" className="md:self-start">
          {words.manage}
        </ButtonLink>
      )}
    </>
  );
}
