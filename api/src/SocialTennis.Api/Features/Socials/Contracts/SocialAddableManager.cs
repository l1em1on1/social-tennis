namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A Social manager of the Club the caller could give a Social to (#341): one login, which may hold several Players.</summary>
/// <param name="UserId">Who they are, for giving them the Social.</param>
/// <param name="Names">Their Players in the Social's Club, by name: at least one.</param>
/// <param name="Email">Only for a manager of the Club, since two members can share a name; null for a Social's own manager (ADR-0024).</param>
public record SocialAddableManager(Guid UserId, IReadOnlyList<string> Names, string? Email);
