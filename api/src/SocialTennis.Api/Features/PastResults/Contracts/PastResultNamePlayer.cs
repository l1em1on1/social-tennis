namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>One of the Players with a shared name, told apart for the Admin.</summary>
/// <param name="Name">The Player's own spelling of it.</param>
/// <param name="Email">Who holds them; none for an unclaimed Player.</param>
/// <param name="Level">Their Level in the Club.</param>
public record PastResultNamePlayer(Guid PlayerId, string Name, string? Email, int? Level);
