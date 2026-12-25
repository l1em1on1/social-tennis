using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Manager starts a Divisional League with the ladder they confirmed:
/// Stage 1 opens (<see cref="StageDates.First"/>), each Team takes its place
/// in that order, in the Divisions the Manager sized, and every pair in a
/// Division gets a Game. There is no Bye. Teams left out stay in
/// the League without a place. Doubles Players still without a
/// partner are removed, with their approved Join Requests, so they may ask
/// again.
/// </summary>
/// <remarks>
/// <para>
/// The request says what the Manager saw happen to everyone: every Team placed
/// or left out, and every Player removed. If that no longer matches the League
/// (a Team was paired, or someone added, since the Start screen loaded), it's
/// a 409 <c>league-changed</c> and nothing happens, so nobody is left out or
/// removed unseen.
/// </para>
/// <para>
/// A League starts once: a second start is a 409 <c>already-started</c>. The
/// League's lock serialises two at once, and the unique Stage number backs it.
/// Knockout Leagues can't start yet. A Foursomes ladder is
/// Divisions of exactly 4 Players, with no Bye: any other size is a 400.
/// </para>
/// </remarks>
public static class StartLeague
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        StartLeagueRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new { l.Type, l.Structure, l.StartDate, l.EndDate, l.StageLength })
            .SingleOrDefaultAsync(cancellationToken);
        if (league is null)
        {
            return TypedResults.NotFound();
        }

        if (await LeagueLadder.CannotStartAsync(db, leagueId, league.Structure, cancellationToken) is { } refusal)
        {
            return refusal;
        }

        if (LeagueFormat.Of(league.Type).FixedDivisionSize is { } fixedSize && request.Divisions.Any(size => size != fixedSize))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["divisions"] = [$"A Foursomes Division is always {fixedSize} Players: add Players, or leave some out, to make a multiple of {fixedSize}."],
            });
        }

        var teams = await db.Teams.Where(t => t.LeagueId == leagueId).Select(t => t.Id).ToListAsync(cancellationToken);
        var unpaired = await LeagueLadder.UnpairedAsync(db, leagueId, league.Type, cancellationToken);
        if (!teams.ToHashSet().SetEquals(request.Ladder.Concat(request.LeftOut))
            || !unpaired.Select(p => p.PlayerId).ToHashSet().SetEquals(request.Removed))
        {
            return Refusals.Conflict(
                RefusalCode.LeagueChanged,
                title: "The League has changed since the start was proposed.",
                detail: "Someone was added, paired or removed in the meantime. Look at the proposed ladder again.");
        }

        foreach (var playerId in request.Removed)
        {
            await LeagueEntry.RemoveAsync(db, leagueId, playerId, cancellationToken);
        }

        var (start, end) = StageDates.First(league.StartDate, league.EndDate, league.StageLength);
        var stage = new Stage
        {
            Id = Guid.NewGuid(),
            LeagueId = leagueId,
            Number = 1,
            StartDate = start,
            EndDate = end,
            OpenedAt = clock.GetUtcNow(),
        };
        db.Stages.Add(stage);
        // Each Division in turn down the ladder, at the sizes the Manager confirmed.
        var position = 0;
        var divisions = new List<IReadOnlyList<Guid>>();
        foreach (var size in request.Divisions)
        {
            divisions.Add([.. request.Ladder.Skip(position).Take(size)]);
            position += size;
        }

        StageLadder.Place(stage, leagueId, league.Type, divisions);
        await db.SaveChangesAsync(cancellationToken);
        var news = await StageNews.OfAsync(db, leagueId, stage.Id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        news.Raise(notifier, user.UserId());
        return TypedResults.NoContent();
    }
}
