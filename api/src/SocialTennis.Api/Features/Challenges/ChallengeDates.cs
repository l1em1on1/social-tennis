using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Challenges;

internal static class ChallengeDates
{
    public static DateOnly LastDay(DateOnly today) => today.AddDays(Challenge.DaysAhead);

    /// <summary>Today is the Club's. Null for a day it can be on.</summary>
    public static FieldProblem? Problem(DateOnly date, DateOnly today) =>
        date < today ? new FieldProblem(FieldErrorCode.DateGone, "The date has passed.")
        : date > LastDay(today) ? new FieldProblem(
            FieldErrorCode.DateTooFarAhead, $"The date is at most {Challenge.DaysAhead} days ahead.", Challenge.DaysAhead)
        : null;

    public static string? Court(string? court) => court?.Trim() is { Length: > 0 } text ? text : null;
}
