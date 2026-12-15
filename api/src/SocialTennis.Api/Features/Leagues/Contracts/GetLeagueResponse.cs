using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// One League as a Manager runs it: its format, who is in it (by join time),
/// its Join Requests (pending first, oldest first; then decided, newest first),
/// and its Teams, oldest first, with their places once it has started.
/// </summary>
/// <param name="TimeZone">The Club's IANA time zone, which its times are shown in (ADR-0016).</param>
/// <param name="DivisionSize">Teams per Division, for a Divisional League of Teams (ADR-0031); null otherwise.</param>
/// <param name="StandingsMode">How its Standings rank, for a Divisional League of Teams; null otherwise.</param>
/// <param name="SubstitutesAllowed">A Player may stand in for a Team's regular Player in one of its Games.</param>
/// <param name="Stage">The current Stage; null until the League starts.</param>
/// <param name="Managers">
/// Who it was given to and runs it, holding the role; none if its Club's managers run it.
/// </param>
/// <param name="RunsClub">
/// The caller runs its Club: gives the League to anyone with a Player there, making them a League manager, and takes
/// it from anyone, themselves too. Its own managers add only League managers, and take it from the others.
/// </param>
/// <param name="WithdrawalRequests">Withdrawal requests waiting on the Manager, oldest first.</param>
public record GetLeagueResponse(
    Guid Id,
    Guid ClubId,
    string ClubName,
    string TimeZone,
    string Name,
    LeagueType Type,
    LeagueStructure Structure,
    DateOnly StartDate,
    DateOnly EndDate,
    StageLength StageLength,
    StageRoll? StageRoll,
    ScoreFormat ScoreFormat,
    int? DivisionSize,
    StandingsMode? StandingsMode,
    bool SubstitutesAllowed,
    IReadOnlyList<LeagueParticipantSummary> Participants,
    IReadOnlyList<LeagueJoinRequestSummary> JoinRequests,
    IReadOnlyList<LeagueTeamSummary> Teams,
    LeagueStageSummary? Stage,
    IReadOnlyList<LeagueManagerSummary> Managers,
    bool RunsClub,
    IReadOnlyList<LeagueWithdrawalSummary> WithdrawalRequests);
