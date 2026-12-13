namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A closure a week's court is in: its days, in the Club's time zone.</summary>
/// <param name="LastDay">None until further notice.</param>
public record SocialCourtClosure(DateOnly FirstDay, DateOnly? LastDay);
