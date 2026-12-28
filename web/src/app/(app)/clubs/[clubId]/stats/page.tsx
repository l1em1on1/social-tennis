import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialStatsTable } from "@/components/social-week-stats";
import { StatsPeriod } from "@/components/stats-period";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { withSocialTotals } from "@/lib/social-week-stats";
import { clubStatsWords as words } from "@/words/club-stats";

export const metadata: Metadata = { title: words.title };

export default async function ClubStatsPage({ params, searchParams }: PageProps<"/clubs/[clubId]/stats">): Promise<ReactNode> {
  const [api, { clubId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(clubId)) notFound();

  const recent = query.period === "recent";
  const { data, response } = await api.GET("/clubs/{clubId}/stats", { params: { path: { clubId }, query: { recent } } });
  if (response.status === 404 || response.status === 403) notFound();
  if (!data) throw new Error(`GET /clubs/${clubId}/stats failed with ${response.status}`);

  return (
    <>
      <BackLink href="/">{words.home}</BackLink>
      <div>
        <PageTitle>{words.title}</PageTitle>
        <p className="text-lg wrap-anywhere">{data.name}</p>
      </div>
      <StatsPeriod path={`/clubs/${clubId}/stats`} recent={recent} />
      {!data.results ? (
        <p>{recent ? words.emptyRecent : words.empty}</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <dl className="grid grid-cols-3 divide-x divide-border rounded-md bg-surface py-3 text-center shadow-card">
              <Total label={words.players} value={data.players.length} />
              <Total label={words.results} value={data.results} />
              <Total label={words.games} value={data.games} />
            </dl>
            <p className="text-sm text-fg-muted">{words.explanation}</p>
          </div>
          <Card title={words.table} className="min-w-0">
            {data.players.length ? (
              <SocialStatsTable
                title={words.table}
                showWinRate
                rows={data.players.map((row) => withSocialTotals({ ...row, own: row.yours, guest: false }))}
              />
            ) : (
              <p>{words.guests}</p>
            )}
          </Card>
        </>
      )}
    </>
  );
}

function Total({ label, value }: { label: string; value: number }): ReactNode {
  return (
    <div className="flex flex-col-reverse justify-end px-1">
      <dt className="text-sm">{label}</dt>
      <dd className="text-3xl font-black tabular-nums">{value}</dd>
    </div>
  );
}
