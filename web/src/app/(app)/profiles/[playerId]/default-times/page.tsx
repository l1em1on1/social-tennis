import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DefaultTimesForm } from "@/components/default-times-form";
import { PageColumn } from "@/components/shell/page-column";
import { DoneState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { weekNotices } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Your usual week" };

/**
 * A Player's default times, on their profile: the time a day they pick takes
 * in every League, unless they give it its own. Only for a Player this login
 * holds; a parent sets each child's. `league`, a League id, is where "Back"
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
        {leagueId ? "Back to your availability" : "Back to Profiles"}
      </BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>Your usual week</PageTitle>
        <p className="break-words text-fg-muted">{player.name} · for all your leagues</p>
      </div>
      <p className="text-sm">
        When can you usually play? Set your times for each day and we&apos;ll use them whenever you pick days in a league. You can always
        change a single day.
      </p>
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
