import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialDrawCard } from "@/components/social-draw-card";
// PROTOTYPE (branch prototype/social-draw-courts): the managers' week page in design 2, by `?variant=M1|M2|M3`.
import { SocialManagePrototype } from "@/components/social-manage-prototype";
import { SocialList } from "@/components/social-list";
import { SocialListAdd } from "@/components/social-list-add";
import { SocialWeekActions } from "@/components/social-week-actions";
import { SocialWeekCard } from "@/components/social-week-card";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { drawPlaces, drawRefusal, formatWeekDate, isDrawAction, isOver, isWeekDate, socialRefusal } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "A week of a social" };

/** The week page's own refusals, from its forms rather than the API's types. */
const FORM_REFUSALS: Record<string, { title: string; description: string }> = {
  pick: { title: "Nobody was added", description: "Pick a member from the list, then add them." },
  guest: {
    title: "That guest wasn't added",
    description: "Give them a name of up to 100 characters, and a rating from 1 to 10,000, or none.",
  },
};

/**
 * One week of a Social, as its managers run it (#15): its settings and note, which they change for this week alone;
 * opening it early, cancelling it or bringing it back; its draw (#16), which they make, make again or take away while
 * it's open and swap names in until it ends; and its list, which they sort, add a member or a guest to, and take
 * anyone off, while it's open. A member who can see the Social but doesn't run it is answered as for a page that isn't
 * there.
 */
export default async function SocialWeekPage({ params, searchParams }: PageProps<"/manage/socials/[socialId]/weeks/[date]">) {
  const [viewer, api, { socialId, date }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!viewer.manages || !isId(socialId) || !isWeekDate(date)) {
    notFound();
  }

  const path = { params: { path: { socialId, date } } };
  const [{ data: week, response }, { data: social }] = await Promise.all([
    api.GET("/socials/{socialId}/sessions/{date}", path),
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
  ]);
  // A week of a Social they can see, but don't run, is a member's; and a date that isn't one of its weeks, none at all.
  if (response.status === 404 || response.status === 403 || (week && !week.canManage)) {
    notFound();
  }
  if (!week || !social) {
    throw new Error(`GET /socials/${socialId}/sessions/${date} failed with ${response.status}`);
  }
  const open = week.status === "Open" && social.endedAt === null;
  const { data: addableList } = open ? await api.GET("/socials/{socialId}/sessions/{date}/addable-players", path) : { data: undefined };
  if (open && !addableList) {
    throw new Error(`GET /socials/${socialId}/sessions/${date}/addable-players failed`);
  }

  const { list, draw } = week;
  const ins = [...list.playing, ...list.waiting];
  const added = typeof query.added === "string" ? ins.find((entry) => entry.playerId === query.added)?.name : undefined;
  const refused =
    typeof query.refused !== "string"
      ? undefined
      : isDrawAction(query.draw)
        ? drawRefusal(query.draw, query.refused)
        : (FORM_REFUSALS[query.refused] ?? socialRefusal(query.refused));
  const done: Record<string, string> = {
    opened: "Done! This week is open for replies now, and you can add to its list.",
    cancelled: "Done! This week is off. Its list stays, in case you bring it back.",
    back: "All set! This week is back on, list and all.",
    drawn: "All set! The draw's made, and members can see their rounds now.",
    redrawn: "All set! The draw's made again, from the list as it is now.",
    undrawn: "Done! The draw's gone. The list stays as it is.",
  };

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{formatWeekDate(week.date)}</h1>
        <p className="text-fg-muted">
          {week.socialName} · {hhmm(week.startTime)}–{hhmm(week.endTime)}
        </p>
      </div>

      {typeof query.done === "string" && done[query.done] && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          {done[query.done]}
        </p>
      )}
      {query.saved === "1" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Got it! This week&apos;s changes are saved. The list&apos;s places follow its courts.
        </p>
      )}
      {(added || typeof query.guest === "string") && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Done! <strong>{added ?? query.guest}</strong> is on the list, at the end.
        </p>
      )}
      {typeof query.removed === "string" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Done! <strong>{query.removed}</strong> is off the list.
        </p>
      )}
      {refused && <ErrorState title={refused.title} description={refused.description} />}

      {/* PROTOTYPE: the managers' designs replace the week, the draw, the list and the adding. */}
      {typeof query.variant === "string" && /^M[123]$/.test(query.variant) && draw ? (
        <SocialManagePrototype variant={query.variant} week={week} />
      ) : (
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start">
        <SocialWeekCard
          week={week}
          actions={
            <SocialWeekActions
              socialId={socialId}
              date={week.date}
              status={week.status}
              ended={social.endedAt !== null}
              drawn={draw !== null}
            />
          }
        />

        <div className="flex flex-col gap-4 md:row-span-2">
          <SocialDrawCard socialId={socialId} week={week} manage ended={social.endedAt !== null} />

          <Card title={`The list (${ins.length})`}>
            {/* Keyed by who's on it, so names added or taken off elsewhere start it again from the list as saved. */}
            <SocialList
              key={ins
                .map((entry) => entry.id)
                .sort()
                .join()}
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
              editable={open}
              over={isOver(week.status)}
            />
          </Card>
        </div>

        {open && addableList && (
          <SocialListAdd socialId={socialId} date={week.date} clubName={social.clubName} addable={addableList.players} />
        )}
      </div>
      )}

      <ButtonLink href={`/manage/socials/${socialId}`} variant="ghost" className="md:self-start">
        Back to {week.socialName}
      </ButtonLink>
    </>
  );
}
