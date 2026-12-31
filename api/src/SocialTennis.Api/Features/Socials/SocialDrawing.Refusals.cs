using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

internal static partial class SocialDrawing
{
    /// <summary>A Social that has ended keeps its weeks played, and their scores can still go in.</summary>
    public static ProblemHttpResult? ScoringClosed(SocialWeek week) => week.Status switch
    {
        SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "The week is off."),
        _ when !week.KeepScores => Refusals.Conflict(RefusalCode.NoScores, "The week doesn't keep scores."),
        SocialSessionStatus.Started or SocialSessionStatus.Ended => null,
        _ => Refusals.Conflict(RefusalCode.SessionNotStarted, "The week hasn't started."),
    };

    public static ProblemHttpResult? MakeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refusals.Conflict(RefusalCode.SessionNotOpen, "The week isn't open."),
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "The week is off."),
            _ => Refusals.Conflict(RefusalCode.SessionStarted, "The week has started."),
        };

    public static ProblemHttpResult? RemoveClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refusals.Conflict(RefusalCode.SessionNotOpen, "The week isn't open."),
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "The week is off."),
            _ => Refusals.Conflict(RefusalCode.SessionStarted, "The week has started."),
        };

    /// <summary>On the night too, until the week ends.</summary>
    public static ProblemHttpResult? ChangeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "The week is off."),
            SocialSessionStatus.Ended => Refusals.Conflict(RefusalCode.SessionEnded, "The week has ended."),
            _ => null,
        };

    public static ProblemHttpResult NoDraw() => Refusals.Conflict(RefusalCode.NoDraw, "The week has no draw.");

    public static ProblemHttpResult NotInGame() =>
        Refusals.Forbidden(RefusalCode.NotInGame, "The caller isn't in the game and doesn't run the Social.");
}
