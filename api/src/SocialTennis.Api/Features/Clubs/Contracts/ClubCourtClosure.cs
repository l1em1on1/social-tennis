namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A time a court is closed: whole days, in the Club's time zone.</summary>
/// <param name="LastDay">None until further notice.</param>
public record ClubCourtClosure(Guid Id, DateOnly FirstDay, DateOnly? LastDay);
