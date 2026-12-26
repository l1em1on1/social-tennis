import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DefaultTimesForm } from "@/components/default-times-form";
import { PageColumn } from "@/components/shell/page-column";
import { DoneState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { usualWeekWords, weekNotices } from "@/words/profiles";

export const metadata: Metadata = { title: usualWeekWords.title };

/**
 * Only for a Player this login holds. `league`, a League id, is where "Back"
 * goes when the Player came from its days.
 */
export default async function DefaultTimesPage({
  params,
  searchParams,
}: PageProps<"/profiles/[playerId]/default-times">): Promise<ReactNode> {
  const [viewer, api, { playerId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const player = viewer.players.find((p) => p.id === playerId);
  if (!isId(playerId) || !player) {
    notFound();
  }
  const { league } = query;
  const leagueId = typeof league === "string" && isId(league) ? league : undefined;
  const notice = weekNotices.read(query);

  const { data, response } = await api.GET("/players/{playerId}/default-times", { params: { path: { playerId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /players/${playerId}/default-times failed with ${response.status}`);
  }

  return (
    <PageColumn>
      <BackLink href={leagueId ? `/leagues/${leagueId}/availability` : "/profiles"}>
        {leagueId ? usualWeekWords.backToAvailability : usualWeekWords.backToProfiles}
      </BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{usualWeekWords.title}</PageTitle>
        <p className="break-words text-fg-muted">{usualWeekWords.whose(player.name)}</p>
      </div>
      <p className="text-sm">{usualWeekWords.intro}</p>
      {notice?.kind === "done" && <DoneState tone="success">{notice.words}</DoneState>}
      {notice?.kind === "refused" && <ErrorState {...notice.words} />}
      <DefaultTimesForm
        key={data.days.map((day) => `${day.weekday}|${day.from}|${day.to}`).join(",")}
        playerId={playerId}
        leagueId={leagueId}
        defaults={data.days}
      />
    </PageColumn>
  );
}
