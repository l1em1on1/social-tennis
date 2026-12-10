import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialDrawCard } from "@/components/social-draw-card";
import { SocialList } from "@/components/social-list";
import { SocialReplies } from "@/components/social-replies";
import { SocialScoreNotice } from "@/components/social-score-notices";
import { SocialWeekCard } from "@/components/social-week-card";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { drawPlaces, formatWeekDate, isOver, isWeekDate, playingCourts } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { ReplyNotice } from "./notices";

export const metadata: Metadata = { title: "A week of a social" };

/**
 * One week of a Social as its members see it (#15): when it is, the courts and the note, and where it stands; each of
 * the member's Players' replies, In, Maybe or Out, while it's open, until it starts; its draw once it's made (#16),
 * with their Players' nights as cards and the board of everyone's court each round (#343, design 2); and its list by
 * name, playing, waiting in order and the Maybes, guests included. Once there's a draw, it says who plays. Whoever runs
 * it also has the way to its managers' page.
 */
export default async function MemberWeekPage({ params, searchParams }: PageProps<"/socials/[socialId]/weeks/[date]">) {
  const [api, { socialId, date }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(socialId) || !isWeekDate(date)) {
    notFound();
  }

  const [{ data: week, response }, { data: social }] = await Promise.all([
    api.GET("/socials/{socialId}/sessions/{date}", { params: { path: { socialId, date } } }),
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
  ]);
  // A Social they can't see, or a date that isn't one of its weeks.
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (!week || !social) {
    throw new Error(`GET /socials/${socialId}/sessions/${date} failed with ${response.status}`);
  }

  const { list, draw } = week;
  const ins = [...list.playing, ...list.waiting];

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{formatWeekDate(week.date)}</h1>
        <p className="text-fg-muted">
          {week.socialName} · {hhmm(week.startTime)}–{hhmm(week.endTime)}
        </p>
      </div>

      <ReplyNotice query={query} players={week.yourPlayers} />
      <SocialScoreNotice query={query} draw={draw} />

      {/* From md, the replies and the draw beside the week and the list (#225). The draw comes straight after the
          replies, so a phone answers "where am I next?" before the week's settings (#343). */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <div className="flex flex-col gap-4">
          {week.yourPlayers.length > 0 && (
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
          )}
          <SocialDrawCard socialId={socialId} week={week} manage={false} ended={social.endedAt !== null} />
        </div>

        <div className="flex flex-col gap-4">
          <SocialWeekCard week={week} />

          <Card title={`The list (${ins.length})`}>
            <SocialList
              date={week.date}
              courts={playingCourts(week.courts).length}
              singles={week.singles}
              ins={ins}
              maybes={list.maybes}
              cut={{
                playing: list.playing.length,
                doublesCourts: Number(list.doublesCourts),
                singlesCourts: Number(list.singlesCourts),
              }}
              drawn={
                draw && {
                  places: drawPlaces(draw).places,
                  doublesCourts: Number(draw.doublesCourts),
                  singlesCourts: Number(draw.singlesCourts),
                }
              }
              over={isOver(week.status)}
              off={week.status === "Cancelled"}
            />
          </Card>
        </div>
      </div>

      {week.canManage && (
        <ButtonLink href={`/manage/socials/${socialId}/weeks/${week.date}`} variant="secondary" className="md:self-start">
          Run this week
        </ButtonLink>
      )}
      <ButtonLink href={`/socials/${socialId}`} variant="ghost" className="md:self-start">
        Back to {week.socialName}
      </ButtonLink>
    </>
  );
}
