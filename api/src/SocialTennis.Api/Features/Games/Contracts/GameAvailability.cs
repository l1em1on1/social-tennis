namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// For the Game's own Players only. A day whose times don't overlap isn't in Shared. NotGiven are the Players who
/// haven't picked any day yet, by name.
/// </summary>
public record GameAvailability(IReadOnlyList<SharedTime> Shared, IReadOnlyList<string> NotGiven);
