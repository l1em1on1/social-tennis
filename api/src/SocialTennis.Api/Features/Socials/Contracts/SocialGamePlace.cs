namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A place is the same in every round, so whoever takes one over plays all its games.</summary>
public record SocialGamePlace(int Place, Guid? EntryId, Guid? PlayerId, string? Name, bool Guest, bool Empty,
    SocialResultCredit? Credit = null);

/// <summary>Only for the week's stats. The draw still names the actual holder.</summary>
public record SocialResultCredit(Guid PlayerId, string Name);
