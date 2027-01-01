import { socialStatsWords } from "@/words/social-week-stats";
import { socialWeekWords as words } from "@/words/social-week";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDayWithYear } from "@/lib/dates";
import { SocialDrawCard } from "@/components/social-draw-card";
import { SocialList } from "@/components/social-list";
import { SocialReplies } from "@/components/social-replies";
import { SocialScoreNotice } from "@/components/social-score-notices";
import { SocialWeekCard } from "@/components/social-week-card";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiWithSession } from "@/lib/api/server";
import { cx } from "@/lib/cx";
import { isId } from "@/lib/ids";
import { drawPlaces, isOver, isWeekDate } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { ReplyNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: words.page };

/** Once there's a draw, it says who plays, not the list. */
export default async function MemberWeekPage({ params, searchParams }: PageProps<"/socials/[socialId]/weeks/[date]">): Promise<ReactNode> {
  const [api, { socialId, date }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(socialId) || !isWeekDate(date)) {
    notFound();
  }

  const [{ data: week, response }, { data: social }] = await Promise.all([
    api.GET("/socials/{socialId}/sessions/{date}", { params: { path: { socialId, date } } }),
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
  ]);
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (!week || !social) {
    throw new Error(`GET /socials/${socialId}/sessions/${date} failed with ${response.status}`);
  }

  const { list, draw } = week;
  const ins = [...list.playing, ...list.waiting];
  const replying = week.yourPlayers.length > 0;
  // A week that's off shows members no draw.
  const drawn = draw !== null && week.status !== "Cancelled";

  return (
    <>
      <BackLink href={`/socials/${socialId}`}>{socialStatsWords.back(week.socialName)}</BackLink>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{formatDayWithYear(week.date)}</PageTitle>
        <p className="text-fg-muted">
          {week.socialName} · {hhmm(week.startTime)}–{hhmm(week.endTime)}
        </p>
      </div>

      <ReplyNotice query={query} players={week.yourPlayers} />
      <SocialScoreNotice query={query} draw={draw} />

      {/* The draw comes straight after the replies, so a phone answers "where am I next?" before the week's settings.
          From md, it has a row to itself below the replies and the week. Without one, the list goes under the week, and
          the last row takes up what the replies need beyond them. */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start">
        {replying && (
          <div className={cx("flex flex-col", !drawn && "md:row-span-2")}>
            <SocialReplies
              socialId={socialId}
              date={week.date}
              status={week.status}
              ended={social.endedAt !== null}
              singles={week.singles}
              courts={week.courts}
              list={list}
              draw={draw}
              limits={social}
              players={week.yourPlayers}
            />
          </div>
        )}
        {drawn && (
          <div className="flex flex-col md:col-span-2 md:row-start-2">
            <SocialDrawCard socialId={socialId} week={week} manage={false} ended={social.endedAt !== null} />
          </div>
        )}
        <div className={cx("flex flex-col md:row-start-1", replying ? "md:col-start-2" : "md:col-span-2")}>
          <SocialWeekCard week={week} />
        </div>
        <Card title={words.list(ins.length)} className={cx("@container", drawn || !replying ? "md:col-span-2" : "md:col-start-2")}>
          <SocialList
            date={week.date}
            courts={week.courts.length}
            singles={week.singles}
            ins={ins}
            maybes={list.maybes}
            cut={{
              playing: list.playing.length,
              doublesCourts: list.doublesCourts,
              singlesCourts: list.singlesCourts,
            }}
            drawn={
              draw && {
                ...drawPlaces(draw),
                doublesCourts: draw.doublesCourts,
                singlesCourts: draw.singlesCourts,
              }
            }
            over={isOver(week.status)}
            off={week.status === "Cancelled"}
          />
        </Card>
      </div>

      {week.canManage && (
        <ButtonLink href={`/manage/socials/${socialId}/weeks/${week.date}`} variant="secondary" className="md:self-start">
          {words.run}
        </ButtonLink>
      )}
    </>
  );
}
