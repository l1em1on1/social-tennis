namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>Neither From nor To is any time.</summary>
public record SharedTime(DateOnly Date, TimeOnly? From, TimeOnly? To);
