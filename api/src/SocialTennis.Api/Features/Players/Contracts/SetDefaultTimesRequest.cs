using FluentValidation;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>A Player's default times, all of them (#276): it replaces what they set before.</summary>
/// <param name="Days">The weekdays with a time, each once; a weekday not listed is any time. None: any time on every day.</param>
public record SetDefaultTimesRequest(IReadOnlyList<WeekdayTimes> Days)
{
    public sealed class Validator : AbstractValidator<SetDefaultTimesRequest>
    {
        public Validator() =>
            RuleFor(request => request.Days)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Say which days, even if none.")
                .Must(days => days.All(day => day is not null))
                .WithMessage("Say which days, even if none.")
                .Must(days => days.Select(day => day.Weekday).Distinct().Count() == days.Count)
                .WithMessage("Give each day of the week once.")
                .Must(days => days.All(day => day.Problem() is null))
                .WithMessage(request => request.Days.Select(day => day.Problem()).First(problem => problem is not null)!)
                .OverridePropertyName("days");
    }
}
