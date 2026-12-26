using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>It starts at the bottom of ToDivision.</summary>
public record MoveTeamRequest(Guid TeamId, int ToDivision)
{
    public sealed class Validator : AbstractValidator<MoveTeamRequest>
    {
        public Validator()
        {
            RuleFor(request => request.TeamId)
                .NotEmpty()
                .WithMessage("Say which Team moves.")
                .OverridePropertyName("teamId");
            RuleFor(request => request.ToDivision)
                .GreaterThanOrEqualTo(1)
                .WithMessage("Divisions are numbered from 1, at the top.")
                .OverridePropertyName("toDivision");
        }
    }
}
