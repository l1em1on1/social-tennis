/**
 * Storybook's stand-in for `@/lib/actions` (#189): the real server actions need
 * the request (`next/headers`) and the API, so `.storybook/preview.tsx` swaps
 * this file in and the real module is never loaded. Same exports, no server.
 *
 * An action never finishes, so a pressed button stays in its pending state.
 * `createLeague`, `createSocial` and `updateSocialWeek` answer with a refusal,
 * so their forms show their errors. `reorderSocialList` never finishes either,
 * so a Social's list keeps the order its moves showed, and `swapInSocialDraw`
 * and `giveSocialDrawPlace` likewise keep a draw's names as a tap changed them.
 * `setNotifications` never finishes too, so the Profiles switch stays as the
 * taps left it, still saving.
 */
import type {
  CloseStageState,
  CreateLeagueState,
  DrawChanged,
  JoinRefusal,
  PartnerRefusal,
  SocialFormState,
  SubmitScoreState,
  WithdrawalRefusal,
} from "../actions";

export type {
  CloseStageState,
  CreateLeagueState,
  DrawChanged,
  JoinRefusal,
  PartnerRefusal,
  SocialFormState,
  SubmitScoreState,
  WithdrawalRefusal,
};

const pending = () => new Promise<never>(() => {});

export const switchActingPlayer = pending;
export const logout = pending;
export const createPlayer = pending;
export const updatePlayer = pending;
export const askToJoinClub = pending;
export const turnOnJoinLink = pending;
export const resetJoinLink = pending;
export const turnOffJoinLink = pending;
export const approveClubMember = pending;
export const removeClubMember = pending;
export const addToClub = pending;
export const withdrawClubInvite = pending;
export const leaveClub = pending;
export const setNotifications = pending;
export const createClub = pending;
export const renameClub = pending;
export const grantLeagueManagerRole = pending;
export const removeLeagueManagerRole = pending;
export const grantSocialManagerRole = pending;
export const removeSocialManagerRole = pending;
export const setLevelAndRating = pending;
export const addClubCourt = pending;
export const updateClubCourt = pending;
export const assignLeagueManager = pending;
export const unassignLeagueManager = pending;
export const makeClubManager = pending;
export const removeClubManager = pending;
export const grantAdmin = pending;
export const revokeAdmin = pending;
export const deleteUser = pending;
export const askToJoinLeague = pending;
export const takeBackLeagueJoinRequest = pending;
export const pairTeam = pending;
export const unpairTeam = pending;
export const approveLeagueJoinRequest = pending;
export const rejectLeagueJoinRequest = pending;
export const addLeagueParticipant = pending;
export const removeLeagueParticipant = pending;
export const askToWithdraw = pending;
export const cancelWithdrawal = pending;
export const decideWithdrawal = pending;
export const withdrawTeam = pending;
export const changePartner = pending;
export const takeBackPartnerLeaving = pending;
export const renameLeague = pending;
export const startLeague = pending;

export async function createLeague(): Promise<CreateLeagueState> {
  return {
    errors: {
      name: ["A League in this Club already has that name."],
      endDate: ["The League must end after it starts."],
    },
  };
}
export const submitScore = pending;
export const voidGame = pending;
export const unvoidGame = pending;
export const closeStage = pending;
export const moveTeam = pending;
export const markTie = pending;
export const saveAvailability = pending;
export const saveDefaultTimes = pending;
export const arrangeGame = pending;
export const setSubstitutesAllowed = pending;
export const nameSubstitute = pending;
export const removeSubstitute = pending;

export async function createSocial(): Promise<SocialFormState> {
  return {
    errors: {
      roundMinutes: ["A round can't be longer than the social."],
      courtIds: ["Pick a court at least."],
      maxLevel: ["The top of the level range can't be below its bottom."],
    },
  };
}
export const updateSocial = pending;
export async function updateSocialWeek(): Promise<SocialFormState> {
  return { errors: { startTime: ["That time has gone already. Pick one still to come."] } };
}
export const endSocial = pending;
export const assignSocialManager = pending;
export const unassignSocialManager = pending;
export const openSocialWeek = pending;
export const cancelSocialWeek = pending;
export const uncancelSocialWeek = pending;
export const reorderSocialList = pending;
export const addPlayerToSocialList = pending;
export const addGuestToSocialList = pending;
export const removeFromSocialList = pending;
export const replyToSocialWeek = pending;
export const makeSocialDraw = pending;
export const removeSocialDraw = pending;
export const swapInSocialDraw = pending;
export const giveSocialDrawPlace = pending;
export const scoreSocialGame = pending;
export const addSocialGame = pending;
