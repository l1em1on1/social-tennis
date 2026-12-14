namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A Club as its managers run it, with numbers for what has a list of its own.</summary>
/// <param name="MemberCount">How many Players are in it: <see cref="GetClubMembers"/> lists them.</param>
/// <param name="InviteCount">How many emails it has pre-approved: <see cref="GetClubInvites"/> lists them.</param>
/// <param name="PendingMembers">Who is asking to join, oldest first: the list itself, since it waits for a manager.</param>
/// <param name="Roles">Who manages it, its Leagues and its Socials.</param>
/// <param name="LeaguesWithPlayersGone">
/// Its Leagues where a place on the ladder is held by a Player no longer in it, latest start first: the list itself,
/// since nothing withdraws their Team by itself.
/// </param>
/// <param name="UsesWorkedOutRating">
/// Whether its Social draws and League starts' proposed ladders read the Rating worked out from results, or go by each
/// member's Level (ADR-0044): its managers switch it (<see cref="SetClubRatingSwitch"/>).
/// </param>
public record GetClubResponse(
    Guid Id,
    string Name,
    int MemberCount,
    int InviteCount,
    IReadOnlyList<PendingClubMember> PendingMembers,
    IReadOnlyList<ClubRoleSummary> Roles,
    IReadOnlyList<LeagueWithPlayersGone> LeaguesWithPlayersGone,
    bool UsesWorkedOutRating);
