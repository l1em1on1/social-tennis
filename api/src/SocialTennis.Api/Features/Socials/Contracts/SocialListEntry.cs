namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Id is the name's own on this week's list. PlayerId is null for a guest. SocialRating is from the latest ratings calculation,
/// and null for members unless the Social shows them. Details only for those who run the Social.
/// </summary>
public record SocialListEntry(
    Guid Id, Guid? PlayerId, string Name, bool Guest, bool HappyToPlaySingles, int? SocialRating, SocialListDetails? Details);
