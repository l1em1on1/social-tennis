using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>From and To only with Window.</summary>
public record AvailabilityDaySetting(DateOnly Date, DayTimes Times, TimeOnly? From, TimeOnly? To)
{
    internal string? Problem() => Times switch
    {
        DayTimes.Window when From is null || To is null => "Give a window both a from and a to time.",
        DayTimes.Window => TimeRules.WindowProblem(From, To),
        DayTimes.Default or DayTimes.AnyTime when From is not null || To is not null => "Only a window has times.",
        DayTimes.Default or DayTimes.AnyTime => null,
        _ => "Pick the default, any time, or a window.",
    };
}
