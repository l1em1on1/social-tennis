using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A Social's settings, all of them, as its manager changes them (#15). Every week not started yet follows, except
/// what a week changed for itself; the weeks already started keep what they had. Its weekday stays as it was created.
/// </summary>
/// <param name="CourtIds">
/// Its usual courts (#352), the top court first: at least one, at most 30, each once, from the Club's enabled courts. One
/// disabled since it was picked may stay.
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
    bool KeepScores = false) : ISocialSettings
{
    public sealed class Validator : AbstractValidator<UpdateSocialRequest>
    {
        public Validator() => SocialRules.SocialSettings(this);
    }
}
