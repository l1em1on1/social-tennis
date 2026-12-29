using FluentValidation;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GuestResultKey(Guid GameId, int Place);

public record SetGuestCreditRequest(bool Link, IReadOnlyList<GuestResultKey> Results)
{
    public sealed class Validator : AbstractValidator<SetGuestCreditRequest>
    {
        public Validator() =>
            RuleFor(request => request.Results)
                .Cascade(CascadeMode.Stop)
                .NotEmpty()
                .Must(results => results.Count <= GetGuestResults.Limit
                    && results.All(r => r is { Place: > 0 } && r.GameId != Guid.Empty)
                    && results.Distinct().Count() == results.Count)
                .WithMessage("Choose each guest result once, from a single page.")
                .OverridePropertyName("results");
    }
}
