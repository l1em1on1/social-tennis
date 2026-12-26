namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>Approved is false while the request waits for a Manager.</summary>
public record PlayerClub(Guid Id, string Name, bool Approved, int? Level);
