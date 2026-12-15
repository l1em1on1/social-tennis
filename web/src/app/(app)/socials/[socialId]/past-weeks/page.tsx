import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialWeeks } from "@/components/social-weeks";
import { ButtonLink } from "@/components/ui/button";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { WEEKS_A_PAGE, describeWhen, pastWeeksPager, weeksOffset } from "@/lib/social";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Past weeks" };

/**
 * A Social's past weeks as its members see them: the latest first, a page at a time (`?past=`), each opening the
 * week's page with its list and its draw. A tap from the Social's page, which shows only the weeks coming up.
 */
export default async function SocialPastWeeksPage({ params, searchParams }: PageProps<"/socials/[socialId]/past-weeks">) {
  const [api, { socialId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(socialId)) {
    notFound();
  }

  const offset = weeksOffset(query.past);
  const [{ data: social, response }, { data: played }] = await Promise.all([
    api.GET("/socials/{socialId}", { params: { path: { socialId } } }),
    api.GET("/socials/{socialId}/sessions", { params: { path: { socialId }, query: { past: true, offset, limit: WEEKS_A_PAGE } } }),
  ]);
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (!social || !played) {
    throw new Error(`GET /socials/${socialId} or its past weeks failed with ${response.status}`);
  }

  const basePath = `/socials/${socialId}`;
  const total = Number(played.page.total);

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{social.name}</PageTitle>
        <p className="text-fg-muted">
          {social.clubName} · {describeWhen(social.weekday, social.startTime, social.endTime)}
        </p>
      </div>

      {/* Half the width from md, as on the Social's page. */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <SocialWeeks
          basePath={basePath}
          title="Past weeks"
          weeks={played.sessions}
          total={total}
          offset={offset}
          empty="None yet: its first week is still to come."
          {...pastWeeksPager(`${basePath}/past-weeks`, offset, total)}
        />
      </div>

      <ButtonLink href={basePath} variant="ghost" className="md:self-start">
        Back to {social.name}
      </ButtonLink>
    </>
  );
}
