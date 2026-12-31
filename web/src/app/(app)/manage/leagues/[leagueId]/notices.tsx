import type { ReactNode } from "react";
import { ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { leagueNotices, teamNotices, entryNotices, withdrawalNotices, managerNotices } from "@/words/league-notices";
/** A move's says so in its card. */
export function LeagueRefusal({ query }: { query: Query }): ReactNode {
  const read = [
    leagueNotices.read(query),
    teamNotices.read(query),
    entryNotices.read(query),
    withdrawalNotices.read(query),
    managerNotices.read(query),
  ];
  for (const notice of read) {
    if (notice?.kind === "refused") return <ErrorState {...notice.words} />;
  }
  return null;
}
