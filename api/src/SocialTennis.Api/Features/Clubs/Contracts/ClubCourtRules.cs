using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>What a court is (#352), shared by adding one and changing it.</summary>
public interface ICourtSettings
{
    int Number { get; }

    CourtSurface Surface { get; }
}

/// <summary>The rules for a court's number and surface. That no other court of the Club has the number is the handler's to ask.</summary>
internal static class ClubCourtRules
{
    public static void Court<T>(AbstractValidator<T> validator)
        where T : ICourtSettings
    {
        validator.RuleFor(request => request.Number)
            .InclusiveBetween(Domain.Court.MinNumber, Domain.Court.MaxNumber)
            .WithMessage($"A court's number is from {Domain.Court.MinNumber} to {Domain.Court.MaxNumber}.")
            .OverridePropertyName("number");
        validator.RuleFor(request => request.Surface)
            .IsInEnum()
            .WithMessage("Pick its surface.")
            .OverridePropertyName("surface");
    }
}
