using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record PairTeamRequest(Guid FirstPlayerId, Guid SecondPlayerId)
{
    public sealed class Validator : AbstractValidator<PairTeamRequest>
    {
        public Validator() =>
            RuleFor(request => request.SecondPlayerId)
                .NotEqual(request => request.FirstPlayerId)
                .WithMessage("A Team is two different Players.")
                .OverridePropertyName("secondPlayerId");
    }
}
