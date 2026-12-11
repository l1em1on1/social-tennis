using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetJoinLinkClubRequest(string Code)
{
    public sealed class Validator : AbstractValidator<GetJoinLinkClubRequest>
    {
        public Validator() => RuleFor(request => request.Code).JoinCode();
    }
}
