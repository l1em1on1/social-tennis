namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Someone the caller could give a League to run (#341): one login, which may hold several Players.</summary>
/// <param name="UserId">Who they are, for giving them the League.</param>
/// <param name="Names">Their Players in the League's Club, by name: at least one.</param>
/// <param name="Email">Only for a manager of the Club, since two members can share a name; null for a League's own manager (ADR-0024).</param>
public record LeagueAddableManager(Guid UserId, IReadOnlyList<string> Names, string? Email);
