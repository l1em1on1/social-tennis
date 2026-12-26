using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>Neither From nor To is any time.</summary>
public record WeekdayTimes(Weekday Weekday, TimeOnly? From, TimeOnly? To)
{
    internal string? Problem() =>
        Enum.IsDefined(Weekday) ? TimeRules.WindowProblem(From, To) : "Pick a day of the week, Monday to Sunday.";
}
