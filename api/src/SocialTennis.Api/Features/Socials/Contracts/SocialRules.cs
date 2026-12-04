using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>What a week of a Social can set for itself (#15), and the Social for every week.</summary>
public interface IWeekSettings
{
    TimeOnly StartTime { get; }

    TimeOnly EndTime { get; }

    int Courts { get; }

    SocialFormat Format { get; }

    RiverStart? RiverStart { get; }

    SocialSingles Singles { get; }

    /// <summary>The courts' names, court 1's first; a blank one for a court with no name, and none for no names.</summary>
    IReadOnlyList<string?>? CourtNames { get; }
}

/// <summary>What a Social sets, beyond its weeks' settings.</summary>
public interface ISocialSettings : IWeekSettings
{
    string Name { get; }

    int RoundMinutes { get; }

    int? MinLevel { get; }

    int? MaxLevel { get; }

    PlayerGender? Gender { get; }

    bool KeepScores { get; }
}

/// <summary>The rules a Social's settings and a week's share, for creating and changing either (#15).</summary>
internal static class SocialRules
{
    public static void WeekSettings<T>(AbstractValidator<T> validator)
        where T : IWeekSettings
    {
        validator.RuleFor(request => request.StartTime)
            .Must(TimeRules.WholeMinutes)
            .WithMessage(TimeRules.WholeMinutesMessage)
            .OverridePropertyName("startTime");
        validator.RuleFor(request => request.EndTime)
            .Cascade(CascadeMode.Stop)
            .Must(TimeRules.WholeMinutes)
            .WithMessage(TimeRules.WholeMinutesMessage)
            .Must((request, end) => end > request.StartTime)
            .WithMessage("A social ends after it starts, on the same day.")
            .OverridePropertyName("endTime");

        validator.RuleFor(request => request.Courts)
            .InclusiveBetween(Social.MinCourts, Social.MaxCourts)
            .WithMessage($"A social uses from {Social.MinCourts} to {Social.MaxCourts} courts.")
            .OverridePropertyName("courts");

        validator.RuleFor(request => request.Format).IsInEnum()
            .WithMessage("Pick how the games are drawn.")
            .OverridePropertyName("format");
        validator.RuleFor(request => request.RiverStart)
            .NotNull()
            .When(request => request.Format == SocialFormat.UpAndDownTheRiver)
            .WithMessage("Pick how round 1 is drawn: by level, or at random.")
            .OverridePropertyName("riverStart");
        validator.RuleFor(request => request.RiverStart)
            .IsInEnum()
            .When(request => request.RiverStart is not null)
            .WithMessage("Round 1 is drawn by level, or at random.")
            .OverridePropertyName("riverStart");
        validator.RuleFor(request => request.RiverStart)
            .Null()
            .When(request => request.Format != SocialFormat.UpAndDownTheRiver)
            .WithMessage("Only up and down the river draws round 1 on its own: leave this out.")
            .OverridePropertyName("riverStart");

        validator.RuleFor(request => request.Singles).IsInEnum()
            .WithMessage("Pick whether there's singles: none, allowed, or singles only.")
            .OverridePropertyName("singles");

        validator.RuleFor(request => request.CourtNames)
            .Cascade(CascadeMode.Stop)
            .Must(names => names is null || names.Count <= Social.MaxCourts)
            .WithMessage($"Name {Social.MaxCourts} courts at most, one name each.")
            .Must(names => names is null || names.All(name => name is null || name.Trim().Length <= CourtNames.MaxLength))
            .WithMessage($"A court's name can be at most {CourtNames.MaxLength} characters.")
            .Must(names => names is null || names.All(name => name is null || TextRules.HasNoControlCharacters(name)))
            .WithMessage(TextRules.ControlCharacterMessage)
            .OverridePropertyName("courtNames");
    }

    public static void SocialSettings<T>(AbstractValidator<T> validator)
        where T : ISocialSettings
    {
        validator.RuleFor(request => request.Name)
            .Cascade(CascadeMode.Stop)
            .Must(name => !string.IsNullOrWhiteSpace(name))
            .WithMessage("Give it a name.")
            .Must(name => name.Trim().Length <= Social.NameMaxLength)
            .WithMessage($"A name can be at most {Social.NameMaxLength} characters.")
            .Must(TextRules.HasNoControlCharacters)
            .WithMessage(TextRules.ControlCharacterMessage)
            .OverridePropertyName("name");

        WeekSettings(validator);

        validator.RuleFor(request => request.RoundMinutes)
            .Cascade(CascadeMode.Stop)
            .InclusiveBetween(Social.MinRoundMinutes, Social.MaxRoundMinutes)
            .WithMessage($"A round lasts from {Social.MinRoundMinutes} to {Social.MaxRoundMinutes} minutes.")
            .Must((request, minutes) => request.EndTime <= request.StartTime || (request.EndTime - request.StartTime).TotalMinutes >= minutes)
            .WithMessage("A round can't be longer than the social.")
            .OverridePropertyName("roundMinutes");

        validator.RuleFor(request => request.MinLevel)
            .Must((request, min) => (min is null) == (request.MaxLevel is null))
            .WithMessage("Give a level range both ends, or neither for any level.")
            .OverridePropertyName("minLevel");
        validator.RuleFor(request => request.MinLevel)
            .InclusiveBetween(Player.MinLevel, Player.MaxLevel)
            .When(request => request.MinLevel is not null)
            .WithMessage($"Levels go from {Player.MinLevel} to {Player.MaxLevel}.")
            .OverridePropertyName("minLevel");
        validator.RuleFor(request => request.MaxLevel)
            .InclusiveBetween(Player.MinLevel, Player.MaxLevel)
            .When(request => request.MaxLevel is not null)
            .WithMessage($"Levels go from {Player.MinLevel} to {Player.MaxLevel}.")
            .OverridePropertyName("maxLevel");
        validator.RuleFor(request => request.MaxLevel)
            .Must((request, max) => request.MinLevel <= max)
            .When(request => request.MinLevel is not null && request.MaxLevel is not null)
            .WithMessage("The top of the level range can't be below its bottom.")
            .OverridePropertyName("maxLevel");

        validator.RuleFor(request => request.Gender)
            .IsInEnum()
            .When(request => request.Gender is not null)
            .WithMessage("A social is for men, for women, or for anyone.")
            .OverridePropertyName("gender");
    }

    /// <summary>A week's note: free text, on more than one line if need be.</summary>
    public static void Note<T>(this IRuleBuilderInitial<T, string?> rule) =>
        rule.Cascade(CascadeMode.Stop)
            .Must(note => note is null || note.Trim().Length <= SocialSession.NoteMaxLength)
            .WithMessage($"A note can be at most {SocialSession.NoteMaxLength} characters.")
            .Must(note => note is null || !note.Any(c => char.IsControl(c) && c is not ('\n' or '\r')))
            .WithMessage(TextRules.ControlCharacterMessage)
            .OverridePropertyName("note");
}
