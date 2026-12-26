namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>One login, which may hold several Players. Email only for a manager of the Club (ADR-0024).</summary>
public record LeagueAddableManager(Guid UserId, IReadOnlyList<string> Names, string? Email);
