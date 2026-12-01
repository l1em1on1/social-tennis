import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DefaultTimesForm } from "@/components/default-times-form";
import { PageColumn } from "@/components/shell/page-column";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your usual week" };

/**
 * A Player's default times (#276; owner, 2026-11-29), on their profile: the
 * time a day they pick takes in every League, unless they give it its own.
 * Only for a Player this login holds; a parent sets each child's. `league`,
 * a League id, is where "Back" goes when the Player came from its days.
 */
export default async function DefaultTimesPage({ params, searchParams }: PageProps<"/profiles/[playerId]/default-times">) {
  const [viewer, api, { playerId }, { saved, league }] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const player = viewer.players.find((p) => p.id === playerId);
  if (!isId(playerId) || !player) {
    notFound();
  }
  const leagueId = typeof league === "string" && isId(league) ? league : undefined;

  const { data, response } = await api.GET("/players/{playerId}/default-times", { params: { path: { playerId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /players/${playerId}/default-times failed with ${response.status}`);
  }

  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">Your usual week</h1>
        <p className="break-words text-fg-muted">{player.name} · for all your leagues</p>
      </div>
      <p className="text-sm">
        When can you usually play? Set your times for each day and we&apos;ll use them whenever you pick days in a league. You can always
        change a single day.
      </p>
      {saved === "1" && (
        <p role="status" className="rounded-md border border-success bg-success-muted px-4 py-3 text-sm">
          All set! Days you&apos;ve picked will use these times, except any you changed.
        </p>
      )}
      {saved === "invalid" && (
        <ErrorState
          title="Hmm, that didn't save"
          description="One of your times is missing or ends before it starts. Fix it and try again."
        />
      )}
      <DefaultTimesForm
        key={data.days.map((day) => `${day.weekday}|${day.from}|${day.to}`).join(",")}
        playerId={playerId}
        leagueId={leagueId}
        defaults={data.days}
      />
      <div>
        <ButtonLink href={leagueId ? `/leagues/${leagueId}/availability` : "/profiles"} variant="secondary">
          {leagueId ? "Back to your availability" : "Back to Profiles"}
        </ButtonLink>
      </div>
    </PageColumn>
  );
}
