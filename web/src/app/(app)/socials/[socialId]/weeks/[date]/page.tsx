import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialDrawCard } from "@/components/social-draw-card";
// PROTOTYPE (branch prototype/social-draw-courts): the draw as courts, by `?variant=`.
import { SocialDrawPrototype } from "@/components/social-draw-prototype";
import { DRAW_VARIANTS } from "@/components/social-draw-prototype-variants";
import { PrototypeSwitcher } from "@/components/prototype-switcher";
import { SocialList } from "@/components/social-list";
import { SocialReplies } from "@/components/social-replies";
import { SocialWeekCard } from "@/components/social-week-card";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { drawPlaces, formatWeekDate, isOver, isWeekDate, replyRefusal } from "@/lib/social";
import { hhmm } from "@/lib/times";

export const metadata: Metadata = { title: "A week of a social" };

/** What a reply just said, by its answer (#15): where the Player now stands is on their card below. */
const REPLIED = { In: "is in", Maybe: "is a maybe", Out: "is out" } as const;

/**
 * One week of a Social as its members see it (#15): when it is, the courts and the note, and where it stands; each of
 * the member's Players' replies, In, Maybe or Out, while it's open, until it starts; its draw once it's made (#16), and
 * each of their Players' rounds in it; and its list by name, playing, waiting in order and the Maybes, guests
 * included. Once there's a draw, it says who plays. Whoever runs it also has the way to its managers' page.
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
  const replied = typeof query.replied === "string" ? week.yourPlayers.find((player) => player.playerId === query.replied) : undefined;
  // Whose reply was refused, by name: one of the member's Players on this page.
  const refusedFor =
    typeof query.player === "string" ? week.yourPlayers.find((player) => player.playerId === query.player)?.name : undefined;
  const refused = typeof query.refused === "string" ? replyRefusal(query.refused, refusedFor) : undefined;
  const variant =
    typeof query.variant === "string" && DRAW_VARIANTS.some((v) => v.key === query.variant) ? query.variant : "now";
  const prototype = variant !== "now" && draw !== null;

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{formatWeekDate(week.date)}</h1>
        <p className="text-fg-muted">
          {week.socialName} · {hhmm(week.startTime)}–{hhmm(week.endTime)}
        </p>
      </div>

      {replied?.answer && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Got it! <strong>{replied.name}</strong> {REPLIED[replied.answer]}.
        </p>
      )}
      {refused && <ErrorState title={refused.title} description={refused.description} />}

      {prototype && draw && (
        <Card title="The draw">
          <SocialDrawPrototype variant={variant} draw={draw} players={week.yourPlayers} />
        </Card>
      )}

      {/* From md, the replies and the week beside the list (#225). */}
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
          <SocialWeekCard week={week} />
        </div>

        <div className="flex flex-col gap-4">
          {!prototype && <SocialDrawCard socialId={socialId} week={week} manage={false} ended={social.endedAt !== null} />}

          <Card title={`The list (${ins.length})`}>
            <SocialList
              socialId={socialId}
              date={week.date}
              courts={Number(week.courts)}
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
              editable={false}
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
      {draw && <PrototypeSwitcher variants={DRAW_VARIANTS} current={variant} />}
    </>
  );
}
