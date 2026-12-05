namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>A Club one of the User's Players is in, or has asked to join.</summary>
/// <param name="Approved">False while the request waits for a Manager.</param>
/// <param name="Level">The Player's Level in this Club, which its managers give (#340); null until they do.</param>
public record PlayerClub(Guid Id, string Name, bool Approved, int? Level);
