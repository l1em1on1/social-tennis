import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialManagers } from "@/components/social-managers";
import { SocialSettingsCard } from "@/components/social-settings-card";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { formatDate } from "@/lib/league";
import { describeWhen, socialRefusal } from "@/lib/social";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Social" };

/** Weeks a page, as the API pages them by default (ADR-0012). */
const WEEKS_A_PAGE = 10;

/** An offset from the URL: a whole number, or the first page. */
const offsetOf = (value: string | string[] | undefined) => (typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : 0);

/**
 * One Social as its managers run it (#15): its settings, which they change or end it from; its weeks to come and past,
 * a page at a time, each opening the week's own page; and who runs it, which a manager of its Club decides. A member
 * who can see the Social but doesn't run it is answered as for a page that isn't there.
 */
export default async function SocialPage({ params, searchParams }: PageProps<"/manage/socials/[socialId]">) {
  const [viewer, api, { socialId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!viewer.manages || !isId(socialId)) {
    notFound();
  }

  const { data: social, response } = await api.GET("/socials/{socialId}", { params: { path: { socialId } } });
  // GET /socials/{id} is for every member: this page is for those who run it.
  if (response.status === 404 || response.status === 403 || (social && !social.canManage)) {
    notFound();
  }
  if (!social) {
    throw new Error(`GET /socials/${socialId} failed with ${response.status}`);
  }

  const upcoming = offsetOf(query.upcoming);
  const past = offsetOf(query.past);
  const weeks = (pastWeeks: boolean, offset: number) =>
    api.GET("/socials/{socialId}/sessions", {
      params: { path: { socialId }, query: { past: pastWeeks, offset, limit: WEEKS_A_PAGE } },
    });
  const [{ data: toCome }, { data: played }, { data: members }] = await Promise.all([
    weeks(false, upcoming),
    weeks(true, past),
    // Who could be given it: only a manager of its Club sees the Club's roles, and decides (#329).
    social.canAssignManagers ? api.GET("/clubs/{clubId}/members", { params: { path: { clubId: social.clubId } } }) : { data: undefined },
  ]);
  if (!toCome || !played || (social.canAssignManagers && !members)) {
    throw new Error(`GET /socials/${socialId}/sessions or /clubs/${social.clubId}/members failed`);
  }

  // The Club's Social managers who don't run it yet, one per login, named by their Players there.
  const running = new Set(social.managers.map((manager) => manager.userId));
  const couldRun = (members?.roles ?? [])
    .filter((role) => role.role === "SocialManager" && !running.has(role.userId))
    .map((role) => ({
      userId: role.userId,
      email: role.email,
      names: (members?.members ?? []).filter((member) => member.userId === role.userId && member.approved).map((member) => member.name),
    }))
    .filter((login) => login.names.length > 0);

  const pageHref = (key: "upcoming" | "past", offset: number) => {
    const other = key === "upcoming" ? past : upcoming;
    const otherKey = key === "upcoming" ? "past" : "upcoming";
    const search = new URLSearchParams();
    if (offset > 0) search.set(key, String(offset));
    if (other > 0) search.set(otherKey, String(other));
    const text = search.toString();
    return `/manage/socials/${socialId}${text ? `?${text}` : ""}`;
  };
  const pager = (key: "upcoming" | "past", offset: number, total: number) => ({
    previousHref: offset > 0 ? pageHref(key, Math.max(0, offset - WEEKS_A_PAGE)) : undefined,
    nextHref: offset + WEEKS_A_PAGE < total ? pageHref(key, offset + WEEKS_A_PAGE) : undefined,
  });
  const ended = social.endedAt !== null;
  const refused = typeof query.refused === "string" ? socialRefusal(query.refused) : undefined;

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{social.name}</h1>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      {query.created === "1" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          All set! <strong>{social.name}</strong> runs every {social.weekday}. Its first week, {formatDate(social.firstDate)}, is open for
          replies now.
        </p>
      )}
      {query.saved === "1" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Got it! The weeks still to come follow the new settings, except what a week changed for itself.
        </p>
      )}
      {query.ended === "1" && ended && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Done! <strong>{social.name}</strong> has ended. Its past weeks stay below.
        </p>
      )}
      {refused && <ErrorState title={refused.title} description={refused.description} />}

      {/* From md, the cards sit two by two (#225). */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <SocialSettingsCard social={social} />

        <SocialManagers
          social={{
            id: social.id,
            name: social.name,
            clubName: social.clubName,
            ended,
            managers: social.managers,
            canAssignManagers: social.canAssignManagers,
          }}
          couldRun={couldRun}
        />

        {!ended && (
          <SocialWeeks
            socialId={social.id}
            title="Weeks to come"
            weeks={toCome.sessions}
            total={Number(toCome.page.total)}
            offset={upcoming}
            empty="None: the social has no weeks left."
            {...pager("upcoming", upcoming, Number(toCome.page.total))}
          />
        )}
        <SocialWeeks
          socialId={social.id}
          title="Past weeks"
          weeks={played.sessions}
          total={Number(played.page.total)}
          offset={past}
          empty="None yet: its first week is still to come."
          {...pager("past", past, Number(played.page.total))}
        />
      </div>

      <ButtonLink href="/manage" variant="ghost" className="md:self-start">
        Back to Manage
      </ButtonLink>
    </>
  );
}
