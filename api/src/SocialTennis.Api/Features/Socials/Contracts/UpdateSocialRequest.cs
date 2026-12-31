using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Weeks not started follow, except in what a week changed for itself. The rating settings are kept while the Social
/// keeps no scores, and so are its invitations while it isn't invitation only.
/// </summary>
public record UpdateSocialRequest(
    string Name,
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
    public sealed class Validator : AbstractValidator<UpdateSocialRequest>
    {
        public Validator() => SocialRules.SocialSettings(this);
    }
}
