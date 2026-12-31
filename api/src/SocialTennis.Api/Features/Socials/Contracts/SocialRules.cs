using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Socials.Contracts;

public interface IWeekSettings
{
    TimeOnly StartTime { get; }

    TimeOnly EndTime { get; }

    IReadOnlyList<Guid> CourtIds { get; }

    SocialFormat Format { get; }

    RiverStart? RiverStart { get; }

    SocialSingles Singles { get; }
}

public interface ISocialSettings : IWeekSettings, ILevelRange
{
    string Name { get; }

    int RoundMinutes { get; }

    PlayerGender? Gender { get; }

    bool InvitationOnly { get; }

    bool KeepScores { get; }

    SocialRatingWeight RatingWeight { get; }

    bool DrawsUseSocialRating { get; }

    bool ShowRatingsToMembers { get; }
}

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
            .WithProblem(new FieldProblem(FieldErrorCode.SocialEndsTooSoon, "A social ends after it starts, on the same day."))
            .OverridePropertyName("endTime");

        // Which courts there are is the Club's: the handler asks (SocialSchedule.CourtsRefused).
        validator.RuleFor(request => request.CourtIds)
            .Cascade(CascadeMode.Stop)
            .Must(ids => ids is { Count: > 0 })
            .WithProblem(new FieldProblem(FieldErrorCode.NoCourts, "Pick a court at least."))
            .Must(ids => ids.Count <= Social.MaxCourts)
            .WithProblem(new FieldProblem(FieldErrorCode.TooManyCourts, $"Pick {Social.MaxCourts} courts at most.", Social.MaxCourts))
            .Must(ids => ids.Distinct().Count() == ids.Count)
            .WithMessage("Pick each court once.")
            .OverridePropertyName("courtIds");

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
    }

    public static void SocialSettings<T>(AbstractValidator<T> validator)
        where T : ISocialSettings
    {
        validator.RuleFor(request => request.Name)
            .Cascade(CascadeMode.Stop)
            .Must(name => !string.IsNullOrWhiteSpace(name))
            .WithProblem(new FieldProblem(FieldErrorCode.NameMissing, "Give it a name."))
            .Must(name => name.Trim().Length <= Social.NameMaxLength)
            .WithProblem(new FieldProblem(FieldErrorCode.NameTooLong, $"A name can be at most {Social.NameMaxLength} characters.", Social.NameMaxLength))
            .Must(TextRules.HasNoControlCharacters)
            .WithProblem(TextRules.ControlCharacters)
            .OverridePropertyName("name");

        WeekSettings(validator);

        validator.RuleFor(request => request.RoundMinutes)
            .Cascade(CascadeMode.Stop)
            .InclusiveBetween(Social.MinRoundMinutes, Social.MaxRoundMinutes)
            .WithProblem(new FieldProblem(FieldErrorCode.RoundLengthOutOfRange,
                $"A round lasts from {Social.MinRoundMinutes} to {Social.MaxRoundMinutes} minutes.", Social.MaxRoundMinutes, Social.MinRoundMinutes))
            .Must((request, minutes) => request.EndTime <= request.StartTime || (request.EndTime - request.StartTime).TotalMinutes >= minutes)
            .WithProblem(new FieldProblem(FieldErrorCode.RoundLongerThanSocial, "A round can't be longer than the social."))
            .OverridePropertyName("roundMinutes");

        validator.LevelRange();

        validator.RuleFor(request => request.Gender)
            .IsInEnum()
            .When(request => request.Gender is not null)
            .WithMessage("A social is for men, for women, or for anyone.")
            .OverridePropertyName("gender");

        validator.RuleFor(request => request.RatingWeight)
            .IsInEnum()
            .WithMessage("Its games count toward ratings in full, half, or not at all.")
            .OverridePropertyName("ratingWeight");
    }
}
