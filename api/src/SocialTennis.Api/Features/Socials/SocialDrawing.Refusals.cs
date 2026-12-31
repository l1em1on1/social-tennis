using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

internal static partial class SocialDrawing
{
    /// <summary>A Social that has ended keeps its weeks played, and their scores can still go in.</summary>
    public static ProblemHttpResult? ScoringClosed(SocialWeek week) => week.Status switch
    {
        SocialSessionStatus.Cancelled => SocialSchedule.Off(),
        _ when !week.KeepScores => Refusals.Conflict(RefusalCode.NoScores, "The week doesn't keep scores."),
        SocialSessionStatus.Started or SocialSessionStatus.Ended => null,
        _ => Refusals.Conflict(RefusalCode.SessionNotStarted, "The week hasn't started."),
    };

    /// <summary>A draw is made, or taken away, only while replies are open.</summary>
    public static ProblemHttpResult? MakeClosed(SocialSchedule schedule, SocialWeek week) => schedule.RepliesClosed(week);

    /// <summary>On the night too, until the week ends.</summary>
    public static ProblemHttpResult? ChangeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Cancelled => SocialSchedule.Off(),
            SocialSessionStatus.Ended => SocialSchedule.WeekEnded(),
            _ => null,
        };

    public static ProblemHttpResult NoDraw() => Refusals.Conflict(RefusalCode.NoDraw, "The week has no draw.");

    public static ProblemHttpResult NotInGame() =>
        Refusals.Forbidden(RefusalCode.NotInGame, "The caller isn't in the game and doesn't run the Social.");
}
