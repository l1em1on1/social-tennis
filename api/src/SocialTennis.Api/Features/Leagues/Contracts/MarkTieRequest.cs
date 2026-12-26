using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record MarkTieRequest(int Division, TieMarkPlace Place, Guid TeamId)
{
    public sealed class Validator : AbstractValidator<MarkTieRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Division).GreaterThanOrEqualTo(1).WithMessage("Divisions are numbered from 1, at the top.").OverridePropertyName("division");
            RuleFor(request => request.Place).IsInEnum().WithMessage("Say whether it's who goes up or who goes down.").OverridePropertyName("place");
            RuleFor(request => request.TeamId).NotEmpty().WithMessage("Say who goes.").OverridePropertyName("teamId");
        }
    }
}
