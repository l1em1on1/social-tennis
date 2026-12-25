import type { ReactNode } from "react";
import { formatDate, formatDates } from "@/lib/dates";
import { ErrorState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { notices, type Query, type RefusedWords } from "@/lib/writes/core";

/**
 * What the League's Manager page says about a write sent back to it, by the place on the page it's about. A
 * confirmation that names a Team carries it beside the notice: `?team=…&notice=move.moved`.
 */

/** A Team on the ladder stays together and in the League once it has started. */
const onTheLadder = {
  title: "They're on the ladder",
  description:
    "Once the league has started, a team on its ladder stays together and in the league. To take it out, withdraw it: it leaves the ladder at the close, or someone you name takes its place (always, in Foursomes). If one of a doubles pair is leaving, tap Partner to swap in a new one instead.",
};

/** A conflict with no words of its own: another Manager decided first, or a Player left the Club. */
const conflict = {
  title: "That didn't go through",
  description: "Someone else may have decided it first, or the player is no longer a member of the club. The lists below are up to date.",
};

/** The League itself: its name, and that it's set up, or started. */
export const leagueNotices = notices("league", {
  refused: {
    name: { title: "That name didn't save", description: "Give the league a name, up to 200 characters." },
  },
  done: {
    created: (name: string) => (
      <>
        All set! <strong>{name}</strong> is ready. Players at the club can ask to join it now, or you can add them below.
      </>
    ),
    started: ({ name, endDate }: { name: string; endDate: string }) => (
      <>
        All set! <strong>{name}</strong> has started. Each Division&apos;s games are to be played by {formatDate(endDate)}.
      </>
    ),
  },
});

/** Its Teams: breaking one up, or pairing two Players. */
export const teamNotices = notices("teams", {
  refused: {
    "on-the-ladder": onTheLadder,
    conflict,
    // The same Player twice, or a pair the API wouldn't make.
    invalid: { title: "That pairing didn't work", description: "Pick two different players who don't have a partner yet." },
  },
});

/** Who's in: a Join Request approved or declined, or a Player added or removed. */
export const entryNotices = notices("entry", {
  refused: {
    // A pair the partner keeps from being approved has its own words, so the Manager knows pressing again won't help.
    "already-in-a-team": {
      title: "That pair can't be approved",
      description:
        "One of them already has a partner in this league. Unpair them first, or the player who asked can take the request back and ask with someone else. Declining it stops them asking again, though you can still add them.",
    },
    "partner-not-a-club-member": {
      title: "That pair can't be approved",
      description:
        "The partner they named isn't a member of the club any more. The player who asked can take the request back and ask with someone else. Declining it stops them asking again, though you can still add them.",
    },
    "on-the-ladder": onTheLadder,
    conflict,
  },
});

/** A Withdrawal: a request to leave decided, or a Team withdrawn. */
export const withdrawalNotices = notices("withdrawals", {
  refused: {
    "already-decided": {
      title: "Someone got there first",
      description: "Another manager approved or declined it first. The lists below are up to date.",
    },
    "already-withdrawn": { title: "That team has withdrawn already", description: "The lists below are up to date." },
    "not-on-the-ladder": {
      title: "That team can't withdraw now",
      description: "It isn't on the ladder of an open Stage any more: the Stage has closed, or the league has ended.",
    },
    conflict,
  },
});

/** Who runs it, from its Managers card. */
export const managerNotices = notices("managers", {
  refused: {
    "no-player-in-club": {
      title: "That didn't save",
      description: "Only someone with a player in the club can run one of its leagues, and they may have left it since.",
    },
    "not-a-league-manager": {
      title: "That didn't save",
      description: "They aren't a league manager here any more. Only a manager of the club can make them one again.",
    },
    "self-removal": { title: "That didn't save", description: "You can't take yourself off a league you run. A manager of the club can." },
  },
});

/** Subs, in their card. */
export const subsNotices = notices("subs", {
  done: { on: "Done! Players can bring in a sub now.", off: "Done! No new subs from now on." },
});

/** A refusal of moving a Team to another Division. */
const didntMove = (description: string): RefusedWords => ({ title: "That move didn't happen", description });

/** Moving a Team mid-Stage, in its card: why it didn't, by the API's type, or where the Team is now. */
export const moveNotices = notices("move", {
  refused: {
    "team-has-results": didntMove(
      "That Team has a result this Stage, so it can't move now: results stay where they were played. It moves at the close instead.",
    ),
    "division-too-small": didntMove("That would leave its Division with one Team still playing. A Division keeps at least two."),
    "not-on-the-ladder": didntMove("That Team isn't on the ladder this Stage: add it when you close the Stage."),
    "team-withdrawn": didntMove("That Team has withdrawn, so it stays where it is until the Stage closes."),
    "stage-closed": didntMove("The league's over, so nobody moves."),
    invalid: didntMove("Pick a Team and a different Division."),
    changed: didntMove("Things moved while you were picking. Have a look and try again."),
  },
  done: {
    moved: ({ name, division }: { name: string; division: number }) =>
      `Done! ${name} is in Division ${division} now, at the bottom, with a game against everyone there still playing. Its unplayed games in its old Division are gone.`,
  },
});

/** The Stage as it is now, once the close moved it on. */
type Stage = NonNullable<components["schemas"]["GetLeagueLadderResponse"]["stage"]>;

/** Closing a Stage: what it did, from the ladder as it is now. */
export const stageNotices = notices("stage", {
  done: {
    closed: ({ ended, stage }: { ended: boolean; stage: Stage }) =>
      ended
        ? "That's a wrap! The last Stage is closed, so the league's over."
        : `Done! Stage ${stage.number - 1} is closed, and Stage ${stage.number} runs ${formatDates(stage.startDate, stage.endDate)}.`,
  },
});

/** Why a write sent back to the League's Manager page didn't go through, above its cards. A move's says so in its card. */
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
