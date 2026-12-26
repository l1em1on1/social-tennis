using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>From and To come as a pair: with both left out, it's any time.</summary>
public record WeekdayTimes(Weekday Weekday, TimeOnly? From, TimeOnly? To)
{
    internal string? Problem() =>
        Enum.IsDefined(Weekday) ? TimeRules.WindowProblem(From, To) : "Pick a day of the week, Monday to Sunday.";
}
