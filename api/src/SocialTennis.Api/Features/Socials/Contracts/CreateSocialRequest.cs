using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Times are in the Club's time zone (ADR-0016). CourtIds has the top court first.</summary>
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
    bool DrawsUseSocialRating = false,
    bool ShowRatingsToMembers = false) : ISocialSettings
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
