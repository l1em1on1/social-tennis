using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A new Social, as its manager sets it up. It runs weekly from its first week on.</summary>
/// <param name="Weekday">The day it's played on: fixed once it's created.</param>
/// <param name="StartTime">A time of day where the Club is (ADR-0016), in whole minutes, as is <paramref name="EndTime"/>.</param>
/// <param name="RoundMinutes">How long a round of the draw lasts, from 5 minutes to the whole social.</param>
/// <param name="CourtIds">
/// Its usual courts, from the Club's enabled courts, the top court first: at least one, at most 30, each once.
/// </param>
/// <param name="RiverStart">For up and down the river, how round 1 is drawn; refused for the other formats.</param>
/// <param name="MinLevel">Who it's for: the lowest Level, with <paramref name="MaxLevel"/>, both or neither.</param>
/// <param name="Gender">Who it's for: one gender, or none for anyone.</param>
/// <param name="InvitationOnly">Only those its managers invite see it and reply, whatever its limits; off when left out.</param>
/// <param name="KeepScores">Whether its games take scores; off when left out.</param>
/// <param name="RatingWeight">How much its games count toward Rating; half when left out.</param>
/// <param name="DrawsUseSocialRating">Whether its draws go by its own rating, for whoever has enough games there; off when left out.</param>
public record CreateSocialRequest(
    string Name,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int RoundMinutes,
    IReadOnlyList<Guid> CourtIds,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int? MinLevel = null,
    int? MaxLevel = null,
    PlayerGender? Gender = null,
    bool InvitationOnly = false,
    bool KeepScores = false,
    SocialRatingWeight RatingWeight = Social.DefaultRatingWeight,
    bool DrawsUseSocialRating = false) : ISocialSettings
{
    public sealed class Validator : AbstractValidator<CreateSocialRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Weekday).IsInEnum()
                .WithMessage("Pick the day it's played on.")
                .OverridePropertyName("weekday");
            SocialRules.SocialSettings(this);
        }
    }
}
