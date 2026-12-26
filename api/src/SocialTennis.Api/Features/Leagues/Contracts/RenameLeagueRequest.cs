using FluentValidation;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record RenameLeagueRequest(string Name)
{
    public sealed class Validator : AbstractValidator<RenameLeagueRequest>
    {
        public Validator() => RuleFor(request => request.Name).LeagueName();
    }
}
