namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>
/// A Player's default times (#276; CONTEXT.md, Default times), Monday first:
/// the time a day they pick takes, in every League, unless they give that day
/// its own. They never make a day free.
/// </summary>
/// <param name="Days">The weekdays with a time set; a weekday not listed is any time.</param>
public record DefaultTimes(IReadOnlyList<WeekdayTimes> Days);
