using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A day a Player picked as free in their Stage (#9, #276), with its time.</summary>
/// <param name="Date">The day.</param>
/// <param name="Times">Its setting: the default for its weekday, any time, or its own window.</param>
/// <param name="From">From when it counts, with To: its own window or its weekday's default. Neither is any time.</param>
/// <param name="To">Until when.</param>
public record AvailabilityDay(DateOnly Date, DayTimes Times, TimeOnly? From, TimeOnly? To);
