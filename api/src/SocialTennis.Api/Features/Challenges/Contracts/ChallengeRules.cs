using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Challenges.Contracts;

/// <summary>Which days it can be on depends on the Club's today, so the handlers check the date (ChallengeDates).</summary>
internal static class ChallengeRules
{
    public static void ChallengeStartTime<T>(this IRuleBuilderInitial<T, TimeOnly?> rule) =>
        rule.Must(time => time is not { } start || TimeRules.WholeMinutes(start))
            .WithMessage(TimeRules.WholeMinutesMessage)
            .OverridePropertyName("startTime");

    public static void ChallengeCourt<T>(this IRuleBuilderInitial<T, string?> rule) =>
        rule.Must(court => court is null || court.Trim().Length <= Game.CourtMaxLength)
            .WithProblem(new FieldProblem(FieldErrorCode.TextTooLong, $"The most is {Game.CourtMaxLength} characters.", Game.CourtMaxLength))
            .Must(court => court is null || TextRules.HasNoControlCharacters(court))
            .WithProblem(TextRules.ControlCharacters)
            .OverridePropertyName("court");
}
