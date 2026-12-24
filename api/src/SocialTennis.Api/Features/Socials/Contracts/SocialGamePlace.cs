namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// One place in a game of the draw, and who holds it: a name on the week's list, or nobody. A place is the same in
/// every round, so whoever takes one over plays all its games.
/// </summary>
/// <param name="Place">Its number in the draw, from 1: what its manager swaps.</param>
/// <param name="EntryId">The name's id on the week's list; null when it's empty.</param>
/// <param name="PlayerId">The Player; null for a guest, or an empty place.</param>
/// <param name="Name">As on the list ("Guest" once a guest's name is forgotten); null when it's empty.</param>
/// <param name="Empty">Its holder left, and no manager has given it to anyone: the screens highlight it.</param>
public record SocialGamePlace(int Place, Guid? EntryId, Guid? PlayerId, string? Name, bool Guest, bool Empty);
