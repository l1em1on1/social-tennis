using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Why a week's draw, or a game's score, can't be made or changed now.</summary>
internal static partial class SocialDrawing
{
    /// <summary>
    /// Why a game's score can't be entered now: only where the week keeps scores, during or after the session,
    /// and not on a week that's off. A Social that has ended keeps its weeks played, and their scores can still go in.
    /// </summary>
    public static ProblemHttpResult? ScoringClosed(SocialWeek week) => week.Status switch
    {
        SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so there's nothing to score."),
        _ when !week.KeepScores => Refusals.Conflict(RefusalCode.NoScores, "This week doesn't keep scores."),
        SocialSessionStatus.Started or SocialSessionStatus.Ended => null,
        _ => Refusals.Conflict(RefusalCode.SessionNotStarted, "This week hasn't started yet, so there's nothing to score."),
    };

    /// <summary>Why the draw can't be made now: as for replies, only while the week is open, before it starts.</summary>
    public static ProblemHttpResult? MakeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refusals.Conflict(RefusalCode.SessionNotOpen, "This week isn't open yet, so there's nobody to draw."),
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so there's no draw to make."),
            _ => Refusals.Conflict(RefusalCode.SessionStarted, "This week's social has started, so the draw can't be made again. You can still swap names."),
        };

    /// <summary>Why the draw can't be taken away now: as making it, only while the week is open, before it starts.</summary>
    public static ProblemHttpResult? RemoveClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Open => null,
            SocialSessionStatus.Upcoming => Refusals.Conflict(RefusalCode.SessionNotOpen, "This week isn't open yet, so it has no draw to take away."),
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so its draw stays as it is."),
            _ => Refusals.Conflict(RefusalCode.SessionStarted, "This week's social has started, so its draw stays. You can still swap names."),
        };

    /// <summary>Why the draw can't change now: its manager swaps names until the week ends, on the night too.</summary>
    public static ProblemHttpResult? ChangeClosed(SocialSchedule schedule, SocialWeek week) =>
        schedule.Social.EndedAt is not null ? SocialSchedule.Ended() : week.Status switch
        {
            SocialSessionStatus.Cancelled => Refusals.Conflict(RefusalCode.SessionOff, "This week's social is off, so its draw can't change."),
            SocialSessionStatus.Ended => Refusals.Conflict(RefusalCode.SessionEnded, "This week's been played, so its draw stays as it was."),
            _ => null,
        };

    public static ProblemHttpResult NoDraw() => Refusals.Conflict(RefusalCode.NoDraw, "There's no draw yet. Make it first.");

    /// <summary>Someone who sees the Social, but neither plays in the game nor runs it.</summary>
    public static ProblemHttpResult NotInGame() =>
        Refusals.Forbidden(
            RefusalCode.NotInGame,
            title: "Only someone in this game, or whoever runs the social, can put its score in.");
}
