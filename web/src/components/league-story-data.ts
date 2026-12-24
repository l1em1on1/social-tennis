import type { components } from "@/lib/api/schema";

/** A singles League under way, with this Player in Division 2 of Stage 1. */
export const RUNNING_LEAGUE: components["schemas"]["PlayerLeague"] = {
  id: "00000000-0000-4000-8000-000000000001",
  clubId: "00000000-0000-4000-8000-000000000002",
  clubName: "Riverside Tennis Club",
  timeZone: "Europe/London",
  name: "Winter Singles",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2026-12-01",
  endDate: "2027-03-31",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Manual",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
  divisionSize: 4,
  standingsMode: "Standard",
  participantCount: 8,
  joined: true,
  joinRequest: null,
  partnerName: null,
  partnerRequest: null,
  stage: { number: 1, startDate: "2026-12-01", endDate: "2026-12-31" },
  place: { division: 2, opponents: [{ teamId: "t2", names: ["Omar Ali"] }] },
  withdrawal: null,
  ended: false,
};
