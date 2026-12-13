namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A Team in a League, as a Manager sees it, and its place on the current Stage's ladder.</summary>
/// <param name="PlayerIds">Its Players, as in the League's participants: one in singles, two in doubles.</param>
/// <param name="Rating">
/// The average of its Players' Ratings in the League's Club, worked out on read; a Team has no
/// Rating of its own (CONTEXT.md, Team).
/// </param>
/// <param name="Position">Its place on the current Stage's ladder, 1 at the top; null if it isn't on it (left out, or came in after the start) or the League hasn't started.</param>
/// <param name="Division">Its Division on that ladder (ADR-0031); null with no place.</param>
/// <param name="Withdrawn">Its withdrawal was accepted: it leaves the ladder at the close.</param>
/// <param name="LeavingPlayerId">
/// In doubles, the Team's Player who leaves at the close, while the Team plays on with subs and the
/// Manager names the new partner; none otherwise.
/// </param>
public record LeagueTeamSummary(
    Guid Id, IReadOnlyList<Guid> PlayerIds, double Rating, int? Position, int? Division, bool Withdrawn = false, Guid? LeavingPlayerId = null);
