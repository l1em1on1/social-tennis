using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record JoinClubRequest(string Code)
{
    public sealed class Validator : AbstractValidator<JoinClubRequest>
    {
        public Validator() => RuleFor(request => request.Code).JoinCode();
    }
}
