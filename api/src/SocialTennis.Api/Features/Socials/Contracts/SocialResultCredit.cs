namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Only for the week's stats. The draw still names the actual holder.</summary>
public record SocialResultCredit(Guid PlayerId, string Name);
