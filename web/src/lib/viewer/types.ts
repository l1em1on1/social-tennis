interface PlayerClub {
  id: string;
  name: string;
  /** False while the request waits for a Manager. */
  approved: boolean;
  /** The Player's Level in this Club, 1 to 5, which its managers give; unset until they do. */
  level: number | null;
}

export type PlayerGender = "Male" | "Female";

/** One of the User's Players: who they are, and which Clubs they are in. No Rating: the holder's routes don't return it. */
export interface PlayerSummary {
  id: string;
  name: string;
  gender: PlayerGender | null;
  clubs: PlayerClub[];
}

export interface Viewer {
  userId: string;
  email: string;
  admin: boolean;
  /**
   * Manages a Club, a League, Socials or coaching, so Manage has something for them. What
   * they may do with one, that Club, League, Social or Game says.
   */
  manages: boolean;
  managesSocials: boolean;
  managesCoaching: boolean;
  /** A League manager can't let people into a Club. */
  managesClub: boolean;
  players: PlayerSummary[];
  /**
   * Null for a User with no Player (just signed up, or a Manager-only account).
   */
  actingPlayer: PlayerSummary | null;
}
