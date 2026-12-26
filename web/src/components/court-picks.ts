import type { ClubCourt } from "@/lib/social";

const inNumberOrder = (courts: readonly ClubCourt[]): boolean =>
  courts.every((court, index) => index === 0 || courts[index - 1].number < court.number);

/** In number order while the picks are, else last. */
export function pickCourt(picked: readonly string[], courtId: string, courts: readonly ClubCourt[]): string[] {
  const byId = new Map(courts.map((court) => [court.id, court]));
  const court = byId.get(courtId);
  if (!court || picked.includes(courtId)) return [...picked];
  const pickedCourts = picked.flatMap((id) => byId.get(id) ?? []);
  if (pickedCourts.length !== picked.length || !inNumberOrder(pickedCourts)) return [...picked, courtId];
  const at = pickedCourts.findIndex((other) => other.number > court.number);
  return at < 0 ? [...picked, courtId] : [...picked.slice(0, at), courtId, ...picked.slice(at)];
}

export function moveCourt(picked: readonly string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= picked.length) return [...picked];
  const moved = [...picked];
  [moved[index], moved[to]] = [moved[to], moved[index]];
  return moved;
}
