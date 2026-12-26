using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>From and To are the day's own window, or its weekday's default. Neither is any time.</summary>
public record AvailabilityDay(DateOnly Date, DayTimes Times, TimeOnly? From, TimeOnly? To);
