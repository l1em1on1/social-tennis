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
/// Every Team is placed or left out, and every Player without a partner removed, as the Manager saw it: a 409 if the
/// League has changed since. The lock serialises two starts, and the unique Stage number backs it.
/// </summary>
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
