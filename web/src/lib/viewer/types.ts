/** A Club a Player is in, or has asked to join. */
export interface PlayerClub {
  id: string;
  name: string;
  /** False while the request waits for a Manager. */
  approved: boolean;
  /** The Player's Level in this Club, 1 to 5, which its managers give (#340); unset until they do. */
  level: number | null;
}

/** What a Player plays as, for men's, women's and mixed leagues. */
export type PlayerGender = "Male" | "Female";

/** One of the User's Players: who they are, and which Clubs they are in. No Rating: the holder's routes don't return it. */
export interface PlayerSummary {
  id: string;
  name: string;
  /** Not asked at first sign-in, so it may be unset. */
  gender: PlayerGender | null;
  /** Each with its own Level for the Player (#340). */
  clubs: PlayerClub[];
}

/** The logged-in User as every page sees them, including who they are acting as. */
export interface Viewer {
  userId: string;
  email: string;
  /** An Admin (CONTEXT.md). */
  admin: boolean;
  /**
   * Manages a Club, a League (#110, #220) or Socials (#15), so Manage has something for them.
   * What they may do with a Club, League, Social or Game, that Club, League, Social or Game says.
   */
  manages: boolean;
  /** Runs Socials (#15): a Club manager, a Social manager or an Admin. Manage lists the ones they run. */
  managesSocials: boolean;
  /** Manages a Club, so can let people into one: a League manager can't. */
  managesClub: boolean;
  players: PlayerSummary[];
  /** The Player the User is acting as; null for a User with no Player (just signed up, or a Manager-only account). */
  actingPlayer: PlayerSummary | null;
}
