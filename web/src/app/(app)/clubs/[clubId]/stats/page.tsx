import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SocialStatsTable } from "@/components/social-week-stats";
import { StatsPeriod } from "@/components/stats-period";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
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
      {!data.socials.results && !data.leagues.results ? (
        <p>{recent ? words.emptyRecent : words.empty}</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <dl className="grid grid-cols-3 divide-x divide-border rounded-md bg-surface py-3 text-center shadow-card">
              <Total label={words.players} value={data.players} />
              <Total label={words.socials} value={data.socials.results} />
              <Total label={words.leagues} value={data.leagues.results} />
            </dl>
            <p className="text-sm text-fg-muted">{words.explanation}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            <Results title={words.socials} results={data.socials} guide={words.socialsGuide} />
            <Results title={words.leagues} results={data.leagues} guide={words.leaguesGuide} />
          </div>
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

function Results({ title, results, guide }: { title: string; results: components["schemas"]["ClubResults"]; guide: string }): ReactNode {
  if (!results.results) return null;
  return (
    <Card title={title} className="min-w-0">
      <div className="flex flex-col gap-2">
        <details>
          <summary className="cursor-pointer py-2 font-bold text-accent underline">{words.events}</summary>
          <dl className="divide-y divide-border">
            {results.events.map((event, index) => (
              <div key={index} className="flex justify-between gap-2 py-2">
                <dt className="wrap-anywhere">{event.name ?? words.privateSocials}</dt>
                <dd className="font-bold tabular-nums">{event.results}</dd>
              </div>
            ))}
          </dl>
        </details>
        {results.players.length ? (
          <SocialStatsTable
            title={title}
            showWinRate
            rows={results.players.map((row) => withSocialTotals({ ...row, own: row.yours, guest: false }))}
          />
        ) : (
          <p>{words.guests}</p>
        )}
        <p className="text-xs text-fg-muted">{guide}</p>
      </div>
    </Card>
  );
}
