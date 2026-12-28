namespace SocialTennis.Api.Features.Socials.Contracts;

public record GetSocialStatsResponse(
    string Name,
    int Weeks,
    int Results,
    IReadOnlyList<SocialStatsRow> Players);
