namespace SocialTennis.Api.Features.Clubs.Contracts;

public record RatedClubPlayer(
    Guid PlayerId,
    string Name,
    bool Unclaimed,
    int? Level,
    int? Rating,
    int? Results,
    DateOnly? LastRatedOn);
