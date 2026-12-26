using FluentValidation;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Coaching.Contracts;

internal static class CoachingRules
{
    public static void Session<T>(AbstractValidator<T> validator)
        where T : ICoachingSessionDetails
    {
        validator.RuleFor(request => request.Name).Line(CoachingSession.NameMaxLength, "name");
        validator.RuleFor(request => request.Audience).IsInEnum().OverridePropertyName("audience");
        validator.RuleFor(request => request.Weekday).IsInEnum().OverridePropertyName("weekday");
        validator.RuleFor(request => request.StartTime)
            .Must(TimeRules.WholeMinutes)
            .WithMessage(TimeRules.WholeMinutesMessage)
            .OverridePropertyName("startTime");
        validator.RuleFor(request => request.EndTime)
            .Cascade(CascadeMode.Stop)
            .Must(TimeRules.WholeMinutes)
            .WithMessage(TimeRules.WholeMinutesMessage)
            .Must((request, end) => end > request.StartTime)
            .WithMessage("The end must be after the start, on the same day.")
            .OverridePropertyName("endTime");
        validator.RuleFor(request => request.Places)
            .InclusiveBetween(1, CoachingSession.MaxPlaces)
            .OverridePropertyName("places");
        validator.RuleFor(request => request.Note).Text(CoachingSession.NoteMaxLength, "note");
    }

    public static void Coach<T>(AbstractValidator<T> validator)
        where T : ICoachDetails
    {
        validator.RuleFor(request => request.Name).Line(Domain.Coach.NameMaxLength, "name");
        validator.RuleFor(request => request.Email).ValidEmailAddress();
        validator.RuleFor(request => request.About).Text(Domain.Coach.AboutMaxLength, "about");
    }

    private static void Line<T>(this IRuleBuilderInitial<T, string> rule, int maxLength, string field) =>
        rule.Cascade(CascadeMode.Stop)
            .Must(value => !string.IsNullOrWhiteSpace(value))
            .WithMessage("A value is required.")
            .Must(value => value.Trim().Length <= maxLength)
            .WithMessage($"The most is {maxLength} characters.")
            .Must(TextRules.HasNoControlCharacters)
            .WithMessage(TextRules.ControlCharacterMessage)
            .OverridePropertyName(field);

    private static void Text<T>(this IRuleBuilderInitial<T, string?> rule, int maxLength, string field) =>
        rule.Cascade(CascadeMode.Stop)
            .Must(value => value is null || value.Trim().Length <= maxLength)
            .WithMessage($"The most is {maxLength} characters.")
            .Must(value => value is null || !value.Any(c => char.IsControl(c) && c is not ('\n' or '\r')))
            .WithMessage(TextRules.ControlCharacterMessage)
            .OverridePropertyName(field);
}
