import { apiWithSession } from "@/lib/api/server";
import { gameCalendarFile } from "@/lib/calendar";
import { isId } from "@/lib/ids";
import { gameWords } from "@/words/game";

// Each Game's file is the signed-in Player's, and its Date can change: never cached.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: RouteContext<"/games/[gameId]/calendar">): Promise<Response> {
  const { gameId } = await params;
  if (!isId(gameId)) {
    return new Response(null, { status: 404 });
  }

  const api = await apiWithSession();
  const { data: game } = await api.GET("/games/{gameId}", { params: { path: { gameId } } });
  if (!game?.date || game.yourPlayerIds.length === 0) {
    return new Response(null, { status: 404 });
  }

  const sides = game.sides.map((side) => side.players.map((player) => player.name).join(" & ")) as [string, string];
  const file = gameCalendarFile({
    id: game.id,
    date: game.date,
    startTime: game.startTime,
    timeZone: game.timeZone,
    setsPerGame: game.scoreFormat.setsPerGame,
    summary: gameWords.calendar.title(sides),
    description: gameWords.calendar.description({
      league: game.leagueName,
      club: game.clubName,
      division: game.division,
      stage: game.stage.number,
    }),
    court: game.court,
    now: new Date(),
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="game-${game.date}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
