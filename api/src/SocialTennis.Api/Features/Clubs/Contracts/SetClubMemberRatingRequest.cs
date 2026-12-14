using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <param name="Rating">1 to 10,000, the higher the stronger.</param>
public record SetClubMemberRatingRequest(int Rating)
{
    public sealed class Validator : AbstractValidator<SetClubMemberRatingRequest>
    {
        public Validator() =>
            RuleFor(request => request.Rating)
                .InclusiveBetween(Player.MinRating, Player.MaxRating)
                .WithMessage($"A rating is between {Player.MinRating} and {Player.MaxRating}.")
                .OverridePropertyName("rating");
    }
}
