using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A Social's settings, all of them, as its manager changes them. Every week not started yet follows, except
/// what a week changed for itself; the weeks already started keep what they had. Its weekday stays as it was created.
/// </summary>
/// <param name="CourtIds">
/// Its usual courts, the top court first: at least one, at most 30, each once, from the Club's enabled courts. One
/// disabled since it was picked may stay.
/// </param>
/// <param name="InvitationOnly">
/// Only those its managers invite see it and reply, whatever its limits; off when left out. Turned on, the replies of
/// those not invited go from the weeks not started. Turned off, its invitations stay for when it's turned on again.
/// </param>
/// <param name="RatingWeight">
/// How much its games count toward Rating; half when left out. Sent while it keeps no scores too, as its settings page
/// keeps it: it stays for when it keeps them again.
/// </param>
/// <param name="DrawsUseSocialRating">
/// Whether its draws go by its own rating, for whoever has enough games there; off when left out. Kept while it keeps no
/// scores, as <paramref name="RatingWeight"/> is.
/// </param>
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
    bool DrawsUseSocialRating = false) : ISocialSettings
{
    public sealed class Validator : AbstractValidator<UpdateSocialRequest>
    {
        public Validator() => SocialRules.SocialSettings(this);
    }
}
