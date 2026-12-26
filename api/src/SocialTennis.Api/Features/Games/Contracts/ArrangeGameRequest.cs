using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// A null Date clears it. StartTime is in the Club's time zone, required with a Date and only with one. Court is free
/// text, for the Players' own reference.
/// </summary>
public record ArrangeGameRequest(DateOnly? Date, TimeOnly? StartTime, string? Court)
{
    public sealed class Validator : AbstractValidator<ArrangeGameRequest>
    {
        public Validator()
        {
            RuleFor(request => request.StartTime)
                .Cascade(CascadeMode.Stop)
                .Must((request, time) => time is null || request.Date is not null)
                .WithMessage("Pick the day as well as the time.")
                // Required with a Date; a Game arranged before start times came in keeps its Date with none.
                .Must((request, time) => request.Date is null || time is not null)
                .WithMessage("Give a start time with the date.")
                .Must(time => time is not { } start || TimeRules.WholeMinutes(start))
                .WithMessage(TimeRules.WholeMinutesMessage)
                .OverridePropertyName("startTime");
            RuleFor(request => request.Court)
                .Must(court => court is null || court.Trim().Length <= Game.CourtMaxLength)
                .WithMessage($"Keep the court to {Game.CourtMaxLength} characters.")
                .Must(court => court is null || TextRules.HasNoControlCharacters(court))
                .WithMessage("The court can't contain control characters.")
                .OverridePropertyName("court");
        }
    }
}
