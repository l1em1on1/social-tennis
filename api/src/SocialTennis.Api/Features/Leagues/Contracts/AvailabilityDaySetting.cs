using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A day a Player picks as free (#9, #276), with its time.</summary>
/// <param name="Date">The day, inside the Stage.</param>
/// <param name="Times">The default for its weekday, any time, or its own window.</param>
/// <param name="From">With Window: from when.</param>
/// <param name="To">With Window: until when, after From.</param>
public record AvailabilityDaySetting(DateOnly Date, DayTimes Times, TimeOnly? From, TimeOnly? To)
{
    /// <summary>What's wrong with it, or none.</summary>
    internal string? Problem() => Times switch
    {
        DayTimes.Window when From is null || To is null => "Give a window both a from and a to time.",
        DayTimes.Window => TimeRules.WindowProblem(From, To),
        DayTimes.Default or DayTimes.AnyTime when From is not null || To is not null => "Only a window has times.",
        DayTimes.Default or DayTimes.AnyTime => null,
        _ => "Pick the default, any time, or a window.",
    };
}
