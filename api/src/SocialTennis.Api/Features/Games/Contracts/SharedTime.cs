namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>From and To both null: any time that day.</summary>
public record SharedTime(DateOnly Date, TimeOnly? From, TimeOnly? To);
