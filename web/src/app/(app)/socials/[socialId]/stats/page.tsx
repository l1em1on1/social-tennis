import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialStatsTable } from "@/components/social-week-stats";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { ButtonLink } from "@/components/ui/button";
import { apiWithSession } from "@/lib/api/server";
import { withSocialTotals } from "@/lib/social-week-stats";
import { isId } from "@/lib/ids";
import { socialStatsWords as words } from "@/words/social-week-stats";

export const metadata: Metadata = { title: words.title };

export default async function SocialStatsPage({ params, searchParams }: PageProps<"/socials/[socialId]/stats">): Promise<ReactNode> {
  const [api, { socialId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(socialId)) notFound();

  const recent = query.period === "recent";
  const { data, response } = await api.GET("/socials/{socialId}/stats", {
    params: { path: { socialId }, query: { recent } },
  });
  if (response.status === 404 || response.status === 403) notFound();
  if (!data) throw new Error(`GET /socials/${socialId}/stats failed with ${response.status}`);

  const social = `/socials/${socialId}`;
  const path = `${social}/stats`;
  return (
    <>
      <BackLink href={social}>{words.back(data.name)}</BackLink>
      <PageTitle>{words.title}</PageTitle>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={path} variant={recent ? "secondary" : "primary"} aria-current={!recent ? "page" : undefined}>
          {words.all}
        </ButtonLink>
        <ButtonLink href={`${path}?period=recent`} variant={recent ? "primary" : "secondary"} aria-current={recent ? "page" : undefined}>
          {words.recent}
        </ButtonLink>
      </div>
      {data.results === 0 ? (
        <p>{recent ? words.emptyRecent : words.empty}</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-xl font-bold">
            {words.weeks(data.weeks)} · {words.results(data.results)}
          </p>
          <SocialStatsTable
            title={words.title}
            rows={data.players.map((row) => withSocialTotals({ ...row, own: row.yours, guest: row.guestDate }))}
          />
          <p className="text-xs text-fg-muted">{words.guide}</p>
        </div>
      )}
    </>
  );
}
