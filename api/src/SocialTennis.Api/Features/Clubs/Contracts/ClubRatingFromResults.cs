namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// Results and LastRatedOn are of its own kind of game alone, though the other kind moves the Rating too. Results is
/// null until a calculation has counted them.
/// </summary>
public record ClubRatingFromResults(int? Rating, int? Results, DateOnly? LastRatedOn);
