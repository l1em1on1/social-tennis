namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// PendingMembers, oldest first, and LeaguesWithPlayersGone are whole lists, since they wait for a manager.
/// </summary>
public record GetClubResponse(
    Guid Id,
    string Name,
    int MemberCount,
    int InviteCount,
    IReadOnlyList<PendingClubMember> PendingMembers,
    IReadOnlyList<ClubRoleSummary> Roles,
    IReadOnlyList<LeagueWithPlayersGone> LeaguesWithPlayersGone,
    bool UsesWorkedOutRating,
    bool LetsChallengesCount);
