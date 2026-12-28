namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetClubStatsResponse(string Name, int Players, ClubResults Socials, ClubResults Leagues);
