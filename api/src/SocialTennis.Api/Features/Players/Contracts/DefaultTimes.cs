namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>A weekday not in Days is any time. Default times never make a day free (CONTEXT.md, Default times).</summary>
public record DefaultTimes(IReadOnlyList<WeekdayTimes> Days);
