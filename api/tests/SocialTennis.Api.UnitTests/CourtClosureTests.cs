using FluentValidation.TestHelper;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.UnitTests;

/// <summary>A court's closure: whole days, from its first to its last, or until further notice (ADR-0045).</summary>
public class CourtClosureTests
{
    private static readonly DateOnly March3 = new(2027, 3, 3);

    [Theory]
    [InlineData(2, false)]
    [InlineData(3, true)]
    [InlineData(10, true)]
    [InlineData(11, false)]
    public void Covers_its_first_and_last_days_and_those_between(int day, bool closed) =>
        Assert.Equal(closed, new CourtClosure { FirstDay = March3, LastDay = new DateOnly(2027, 3, 10) }.Covers(new DateOnly(2027, 3, day)));

    [Fact]
    public void Without_a_last_day_covers_every_day_from_its_first() =>
        Assert.Equal(
            [false, true, true],
            new[] { March3.AddDays(-1), March3, March3.AddYears(5) }.Select(new CourtClosure { FirstDay = March3 }.Covers));

    [Fact]
    public void Takes_a_last_day_on_or_after_its_first_or_none()
    {
        var validator = new AddCourtClosureRequest.Validator();
        validator.TestValidate(new AddCourtClosureRequest(March3, March3)).ShouldNotHaveAnyValidationErrors();
        validator.TestValidate(new AddCourtClosureRequest(March3, null)).ShouldNotHaveAnyValidationErrors();
        validator.TestValidate(new AddCourtClosureRequest(March3, March3.AddDays(-1))).ShouldHaveValidationErrorFor("lastDay");
        validator.TestValidate(new AddCourtClosureRequest(default, null)).ShouldHaveValidationErrorFor("firstDay");
    }
}
