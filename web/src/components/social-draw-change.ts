import type { components } from "@/lib/api/schema";
import type { DrawPlace } from "@/lib/social";

type Schemas = components["schemas"];
export type Round = Schemas["SocialDrawRound"];
export type Entry = Schemas["SocialListEntry"];

type Swap = { kind: "swap"; round: number; first: number; second: number };
/** In every round. */
type Give = { kind: "give"; place: number; entry: Entry };
export type Change = Swap | Give;

export type Shown = { rounds: Round[]; waiting: Entry[]; places: DrawPlace[] };

function mapPlaces(round: Round, map: (place: DrawPlace) => DrawPlace): Round {
  return { ...round, games: round.games.map((game) => ({ ...game, side1: game.side1.map(map), side2: game.side2.map(map) })) };
}

function swapIn(round: Round, { first, second }: Swap): Round {
  const all = round.games.flatMap((game) => [...game.side1, ...game.side2]);
  const of = (n: number): DrawPlace | undefined => all.find((place) => place.place === n);
  return mapPlaces(round, (place) => (place.place === first ? of(second) : place.place === second ? of(first) : place) ?? place);
}

/** As someone waiting, or null for an empty place. */
function holderOf(place: DrawPlace | undefined): Entry | null {
  if (!place || place.empty || !place.entryId || !place.name) return null;
  return {
    id: place.entryId,
    playerId: place.playerId,
    name: place.name,
    guest: place.guest,
    happyToPlaySingles: false,
    socialRating: null,
    details: null,
  };
}

/**
 * A place given is held in every round still to score, and whoever held it
 * takes their spot in the line.
 */
function give(shown: Shown, { place: given, entry }: Give): Shown {
  const holder = holderOf(shown.places.find((place) => place.place === given));
  const take = (place: DrawPlace): DrawPlace =>
    place.place === given
      ? { ...place, entryId: entry.id, playerId: entry.playerId, name: entry.name, guest: entry.guest, empty: false }
      : place;
  return {
    rounds: shown.rounds.map((round) => (round.scored ? round : mapPlaces(round, take))),
    waiting: shown.waiting.flatMap((waiting) => (waiting.id !== entry.id ? [waiting] : holder ? [holder] : [])),
    places: shown.places.map(take),
  };
}

export function changed(shown: Shown, change: Change): Shown {
  switch (change.kind) {
    case "swap":
      return { ...shown, rounds: shown.rounds.map((round) => (round.round === change.round ? swapIn(round, change) : round)) };
    case "give":
      return give(shown, change);
  }
}
