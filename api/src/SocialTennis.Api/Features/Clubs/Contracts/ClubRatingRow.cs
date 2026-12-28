namespace SocialTennis.Api.Features.Clubs.Contracts;

public record ClubRatingRow(
    Guid PlayerId,
    string Name,
    bool Unclaimed,
    int? Level,
    int? Rating,
    int? Results,
    DateOnly? LastRatedOn);
