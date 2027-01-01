"use server";

import { isDay } from "@/lib/dates";
import { holdsPlayer } from "@/lib/viewer";
import { windowOf } from "@/lib/times";
import { ids, refuse, write } from "@/lib/writes";
import { availabilityNotices } from "@/words/availability";

/**
 * Replaces every day saved before. A day not ticked isn't free, whatever its
 * row in the list still says; a day ticked with no row takes its default.
 */
export async function saveAvailability(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  if (!(await holdsPlayer(path.playerId))) return;
  const availability = availabilityNotices.at(`/leagues/${path.leagueId}/availability`);

  const days = [...new Set(formData.getAll("dates").filter(isDay))].map((date) => {
    const times = formData.get(`times-${date}`);
    if (times === "Window") {
      const window = windowOf(formData, `times-${date}`);
      return window === "invalid" ? ("invalid" as const) : { date, times: "Window" as const, ...window };
    }
    return { date, times: times === "AnyTime" ? ("AnyTime" as const) : ("Default" as const), from: null, to: null };
  });
  if (days.includes("invalid")) refuse(availability.on(400, "invalid"));

  await write(
    (api) =>
      api.PUT("/leagues/{leagueId}/players/{playerId}/availability", {
        params: { path },
        body: { days: days.flatMap((day) => (day === "invalid" ? [] : [day])) },
      }),
    {
      // 400: a day the Stage no longer takes; 404/409: the Stage closed meanwhile. The page shows how things stand.
      refused: [availability.on(400, "changed"), availability.on(404, "changed"), availability.on(409, "changed")],
      land: availability.done("saved"),
    },
  );
}
