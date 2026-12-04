using FluentValidation;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A new Social, as its manager sets it up (#15, ADR-0038). It runs weekly from its first week on.</summary>
/// <param name="Weekday">The day it's played on: fixed once it's created.</param>
/// <param name="StartTime">A time of day where the Club is (ADR-0016), in whole minutes, as is <paramref name="EndTime"/>.</param>
/// <param name="RoundMinutes">How long a round of the draw lasts, from 5 minutes to the whole social.</param>
/// <param name="Courts">The usual number of courts, from 1 to 30.</param>
/// <param name="RiverStart">For up and down the river, how round 1 is drawn; refused for the other formats.</param>
/// <param name="MinLevel">Who it's for: the lowest Level, with <paramref name="MaxLevel"/>, both or neither.</param>
/// <param name="Gender">Who it's for: one gender, or none for anyone.</param>
/// <param name="KeepScores">Whether its games take scores; off when left out.</param>
/// <param name="CourtNames">
/// The usual names of its courts, court 1's first, each up to 50 characters: a blank one for a court with no name, and
/// none for no names. Court 1 has the strongest games, and a singles court comes after the doubles.
/// </param>
public record CreateSocialRequest(
    string Name,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int RoundMinutes,
    int Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int? MinLevel = null,
    int? MaxLevel = null,
    PlayerGender? Gender = null,
    bool KeepScores = false,
    IReadOnlyList<string?>? CourtNames = null) : ISocialSettings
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
