import { notices, type RefusedWords } from "@/lib/writes/core";

const didntGoThrough = (description: string): RefusedWords => ({ title: "That request didn't go through", description });

export const joinNotices = notices("join", {
  refused: {
    "partner-in-a-team": didntGoThrough("That partner's got a partner in this league already. Pick someone else, or ask alone."),
    "partner-in-a-request": didntGoThrough(
      "That partner's in a request to join this league already, their own or someone else's. Once it's decided or taken back, try again.",
    ),
    "named-as-partner": didntGoThrough(
      "Someone's already asked to join this league with you. Take that back first if you'd rather ask yourself.",
    ),
    // The partner left the Club since the page loaded: the API answers 404.
    "partner-gone": didntGoThrough("That partner isn't a member of the club any more. Pick someone else."),
    // Its last Stage closed since the page loaded.
    "league-ended": didntGoThrough("That league has finished, so there's nothing left to join. Look out for the next one."),
  },
});

export const leagueWords = {
  nameFirst: "Tell us your name first",
  nameHint: "Save it on Home, then join a club and its leagues.",
  empty: "Not in a league yet",
  emptyHint: "Ask to join one below, or a manager can add you.",
  joinable: "You can join",
  nothing: "Nothing else to join",
  clubFirst: "Join a club first",
  wait: "When a manager sets up a new league at your club, it shows up here.",
  clubHint: "Leagues belong to a club. Ask your club's manager for its join link, or to add you.",
  ended: "Ended",
  joined: "Joined",
  missing: "Not on the ladder",
  notPlaced: "The league's started, but you're not on its ladder. If that's a mistake, ask the manager.",
  noPartner: "No partner yet: the manager pairs you up.",
  open: "Open the ladder",
  see: "See the league",
  sent: "Request sent",
  rejected: "Not accepted",
  turnedDown: "A manager turned this one down. If you think that's a mistake, ask them: they can still add you.",
  partnerLabel: "Partner (optional)",
  partnerHint: "Agreed to play with someone? Name them here. Leave it empty to join alone, and the manager pairs you up.",
  members: "Club members",
  placeholder: "Type a name…",
  asking: "Asking…",
  ask: "Ask to join",
  started: "Already started: if you join now, you wait for a place on the ladder.",
  takingBack: "Taking back…",
  takeBack: "Take back",
  named: "Asked with you",
  mine: (name: string) => `${name}'s leagues`,
  switchPlayer: (name: string) => `You're looking as ${name}. To see someone else's leagues, switch player at the top.`,
  division: (number: number) => `Division ${number}`,
  finished: (division?: number) =>
    `That's a wrap: the league's over${division === undefined ? "." : `. You finished in Division ${division}.`}`,
  players: (count: number) =>
    `${count} ${count === 1 ? "player" : "players"} so far. The ladder shows up once the manager starts the league.`,
  games: ({ opponents, foursomes, multiple, end }: { opponents: string; foursomes: boolean; multiple: boolean; end: string }) => (
    <>
      {foursomes ? "You play 3 games with and against " : "You play "}
      <strong>{opponents}</strong>
      {!foursomes && multiple && ", once each,"} by <strong>{end}</strong>.
    </>
  ),
  partner: (name: string) => (
    <>
      Partner: <strong>{name}</strong>
    </>
  ),
  openLabel: (name: string) => `Open the ladder of ${name}`,
  seeLabel: (name: string) => `See the league: ${name}`,
  request: ({ partner, date }: { partner?: string | null; date: string }) =>
    `You asked${partner ? ` with ${partner}` : ""} on ${date}. A manager decides.`,
  cancelJoin: (name: string) => `Take back the request to join ${name}`,
  askLabel: (name: string) => `Ask to join ${name}`,
  namedRequest: ({ name, date }: { name: string; date: string }) =>
    `${name} asked to join with you as partners on ${date}. A manager decides. Not playing together? Take it back.`,
  cancelPartner: ({ name, league }: { name: string; league: string }) => `Take back ${name}'s request to join ${league} with you`,
};
