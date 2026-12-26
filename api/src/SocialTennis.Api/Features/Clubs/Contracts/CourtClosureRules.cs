using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public interface ICourtClosureDays
{
    DateOnly FirstDay { get; }

    DateOnly? LastDay { get; }
}

internal static class CourtClosureRules
{
    public static void Days<T>(AbstractValidator<T> validator)
        where T : ICourtClosureDays
    {
        validator.RuleFor(request => request.FirstDay)
            .NotEmpty()
            .WithMessage("Pick the first day it's closed.")
            .OverridePropertyName("firstDay");
        validator.RuleFor(request => request.LastDay)
            .Must((request, last) => last is null || last >= request.FirstDay)
            .WithMessage("Its last day can't be before its first.")
            .OverridePropertyName("lastDay");
    }
}
