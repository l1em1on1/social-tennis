import type { ManagedSession, MemberClubCoaching } from "@/lib/coaching";

export const RIVERSIDE_ID = "00000000-0000-4000-8000-0000000000c1";
export const ALEX = { id: "00000000-0000-4000-8000-0000000000a1", name: "Alex Morgan" };
export const SAM = { id: "00000000-0000-4000-8000-0000000000a2", name: "Sam Morgan" };
export const JO = { id: "00000000-0000-4000-8000-0000000000a3", name: "Jo Bennett" };
export const NIA = { id: "00000000-0000-4000-8000-0000000000a4", name: "Nia Brooks" };

export const COACH = {
  id: "00000000-0000-4000-8000-0000000000d1",
  name: "Casey Lane",
  email: "casey.lane@example.com",
  about: "Runs the adult groups. Email any time.",
};

const IMPROVERS = {
  id: "00000000-0000-4000-8000-0000000000e1",
  name: "Improvers",
  audience: "Adults" as const,
  weekday: "Tuesday" as const,
  startTime: "19:00:00",
  endTime: "20:30:00",
  places: 3,
  note: "£8 a week, pay the coach.",
  minLevel: 2,
  maxLevel: 4,
  takesReplies: true,
};

export const MANAGED_IMPROVERS: ManagedSession = {
  ...IMPROVERS,
  weeks: [
    { date: "2026-11-24", cancelled: false, started: false, players: [ALEX], maybes: [SAM] },
    { date: "2026-12-01", cancelled: true, started: false, players: [SAM], maybes: [] },
    { date: "2026-12-08", cancelled: false, started: false, players: [], maybes: [] },
  ],
};

export const RIVERSIDE_COACHING: MemberClubCoaching = {
  id: RIVERSIDE_ID,
  name: "Riverside Tennis Club",
  sessions: [
    {
      ...IMPROVERS,
      yourPlayerIds: [ALEX.id, SAM.id],
      weeks: [
        { date: "2026-11-24", cancelled: false, started: false, playersIn: 2, yourReplies: [{ playerId: ALEX.id, answer: "In" }] },
        { date: "2026-12-01", cancelled: true, started: false, playersIn: 1, yourReplies: [{ playerId: ALEX.id, answer: "Maybe" }] },
        { date: "2026-12-08", cancelled: false, started: false, playersIn: 3, yourReplies: [] },
        { date: "2026-12-15", cancelled: false, started: false, playersIn: 0, yourReplies: [] },
      ],
    },
  ],
  coaches: [COACH],
};
