using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.UnitTests;

/// <summary>Each rule a form's reader can break has a code of its own, with the values its words need.</summary>
public class FormRulesTests
{
    private static readonly CreateLeagueRequest League = new(
        "Winter Ladder",
        LeagueType.SinglesMen,
        LeagueStructure.Divisional,
        new DateOnly(2027, 1, 1),
        new DateOnly(2027, 6, 30),
        new StageLength(1, StageLengthUnit.Months),
        StageRoll.Manual,
        new ScoreFormat(6, 3, true));

    private static readonly CreateSocialRequest Social = new(
        "Club Night",
        Weekday.Thursday,
        new TimeOnly(19, 0),
        new TimeOnly(21, 0),
        20,
        [Guid.NewGuid()],
        SocialFormat.FullRedraw,
        null,
        SocialSingles.None);

    private static readonly CloseStageRequest Close = new([[Guid.NewGuid()]], [], new DateOnly(2027, 2, 1), new DateOnly(2027, 2, 28));

    public static TheoryData<string, CreateLeagueRequest, string, FieldErrorCode, int?, int?> Leagues => new()
    {
        { "blank name", League with { Name = " " }, "name", FieldErrorCode.NameMissing, null, null },
        { "long name", League with { Name = new string('x', 201) }, "name", FieldErrorCode.NameTooLong, 200, null },
        { "tab in its name", League with { Name = "Winter\tLadder" }, "name", FieldErrorCode.OddCharacters, null, null },
        { "ends as it starts", League with { EndDate = League.StartDate }, "endDate", FieldErrorCode.LeagueEndsTooSoon, null, null },
        { "no Stage length", League with { StageLength = new(0, StageLengthUnit.Weeks) }, "stageLength.count", FieldErrorCode.StageLengthOutOfRange, StageLength.MaxCount, StageLength.MinCount },
        { "Division of one", League with { DivisionSize = 1 }, "divisionSize", FieldErrorCode.DivisionSizeOutOfRange, Domain.League.MaxDivisionSize, Domain.League.MinDivisionSize },
        { "roll on a Knockout, which the form never sends", League with { Structure = LeagueStructure.Knockout }, "stageRoll", FieldErrorCode.Invalid, null, null },
    };

    public static TheoryData<string, CreateSocialRequest, string, FieldErrorCode, int?, int?> Socials => new()
    {
        { "blank name", Social with { Name = "" }, "name", FieldErrorCode.NameMissing, null, null },
        { "ends as it starts", Social with { EndTime = Social.StartTime }, "endTime", FieldErrorCode.SocialEndsTooSoon, null, null },
        { "no courts", Social with { CourtIds = [] }, "courtIds", FieldErrorCode.NoCourts, null, null },
        { "too many courts", Social with { CourtIds = [.. Enumerable.Range(0, Domain.Social.MaxCourts + 1).Select(_ => Guid.NewGuid())] }, "courtIds", FieldErrorCode.TooManyCourts, Domain.Social.MaxCourts, null },
        { "no round length", Social with { RoundMinutes = 0 }, "roundMinutes", FieldErrorCode.RoundLengthOutOfRange, Domain.Social.MaxRoundMinutes, Domain.Social.MinRoundMinutes },
        { "round longer than it", Social with { EndTime = new TimeOnly(19, 10) }, "roundMinutes", FieldErrorCode.RoundLongerThanSocial, null, null },
        { "half a level range", Social with { MinLevel = 2 }, "minLevel", FieldErrorCode.LevelRangeHalfGiven, null, null },
        { "level past the top", Social with { MinLevel = 1, MaxLevel = 9 }, "maxLevel", FieldErrorCode.LevelOutOfRange, Player.MaxLevel, Player.MinLevel },
        { "levels the wrong way round", Social with { MinLevel = 4, MaxLevel = 2 }, "maxLevel", FieldErrorCode.LevelRangeUpsideDown, null, null },
    };

    [Theory]
    [MemberData(nameof(Leagues))]
    public void A_League_the_form_can_get_wrong(string wrong, CreateLeagueRequest request, string field, FieldErrorCode code, int? limit, int? min) =>
        AssertProblem(new CreateLeagueRequest.Validator(), League, request, wrong, field, code, limit, min);

    [Theory]
    [MemberData(nameof(Socials))]
    public void A_Social_the_form_can_get_wrong(string wrong, CreateSocialRequest request, string field, FieldErrorCode code, int? limit, int? min) =>
        AssertProblem(new CreateSocialRequest.Validator(), Social, request, wrong, field, code, limit, min);

    [Fact]
    public void A_weeks_note_that_is_too_long()
    {
        var week = new UpdateSocialSessionRequest(new(19, 0), new(21, 0), [Guid.NewGuid()], SocialFormat.FullRedraw, null, SocialSingles.None);

        AssertProblem(
            new UpdateSocialSessionRequest.Validator(), week, week with { Note = new string('x', SocialSession.NoteMaxLength + 1) },
            "long note", "note", FieldErrorCode.TextTooLong, SocialSession.NoteMaxLength, null);
    }

    [Fact]
    public void A_next_Stage_with_its_dates_the_wrong_way_round_or_only_one()
    {
        var validator = new CloseStageRequest.Validator();

        AssertProblem(
            validator, Close, Close with { NextEndDate = new DateOnly(2027, 1, 31) }, "ends first", "nextEndDate", FieldErrorCode.NextStageEndsTooSoon, null, null);
        AssertProblem(validator, Close, Close with { NextEndDate = null }, "no end", "nextEndDate", FieldErrorCode.NextStageHalfDated, null, null);
    }

    private static void AssertProblem<T>(
        AbstractValidator<T> validator, T right, T request, string wrong, string field, FieldErrorCode code, int? limit, int? min)
    {
        Assert.True(validator.Validate(right).IsValid);

        var failure = Assert.Single(validator.Validate(request).Errors);
        var problem = FieldProblemRules.ProblemOf(failure);
        Assert.True((failure.PropertyName, problem.Code, problem.Limit, problem.Min) == (field, code, limit, min), $"{wrong}: {failure.PropertyName} {problem}");
    }
}
