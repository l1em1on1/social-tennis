using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// An Admin saves the Club's preview of Past results, replacing the upload saved before: the next nightly run counts its
/// rows. By its id, so what's saved is the preview the Admin looked over, not one uploaded since. Saved already, it
/// stays as it is.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>A name two or more of the Club's Players have</b> is bound to the one the Admin picked
/// (<see cref="PastResultPlayer"/>). One left unpicked, or picked from outside them, refuses the save: the names
/// changed since the preview was read, say, and the page shows them again.</item>
/// <item><b>A name no one has</b> becomes an unclaimed Player, with the Level the Admin gave it, if any
/// (<see cref="UnclaimedPlayers"/>).</item>
/// <item><b>The Club's unclaimed Players</b> from the upload before are kept for a name they still have, with their
/// Levels, and the rest are removed.</item>
/// </list>
/// </remarks>
public static class SavePastResults
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid uploadId,
        SavePastResultsRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        var upload = await db.PastResultsUploads
            .Where(u => u.Id == uploadId && u.ClubId == clubId)
            .Select(u => new { u.SavedAt, Results = u.Results.Select(r => new { r.Home, r.Away }).ToList() })
            .SingleOrDefaultAsync(cancellationToken);
        if (upload is null)
        {
            return TypedResults.NotFound();
        }

        if (upload.SavedAt is not null)
        {
            return TypedResults.NoContent();
        }

        var players = await ClubMembers.Rated(db)
            .Where(m => m.ClubId == clubId)
            .Select(m => new { m.PlayerId, m.Player.Name, Unclaimed = m.Status == ClubMembershipStatus.Unclaimed })
            .ToListAsync(cancellationToken);
        var names = new PastResultNames(players.Select(p => (p.PlayerId, p.Name)), []);
        var unclaimed = players.Where(p => p.Unclaimed).Select(p => p.PlayerId).ToHashSet();
        var picks = ByName(request.Picks.Select(p => (p.Name, p.PlayerId)));
        var levels = ByName(request.Levels.Select(l => (l.Name, l.Level)));

        var bound = new Dictionary<string, Guid>();
        var added = new List<string>();
        foreach (var name in upload.Results.SelectMany(r => r.Home.Concat(r.Away)).Select(PastResultNames.KeyOf).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            switch (names.PlayersNamed(name))
            {
                case []:
                    added.Add(name);
                    break;
                case [var only]:
                    if (unclaimed.Contains(only))
                    {
                        bound[name] = only;
                    }

                    break;
                case var shared:
                    if (!picks.TryGetValue(name, out var picked) || !shared.Contains(picked))
                    {
                        return Refusals.Conflict(RefusalCode.SharedNameNotPicked, "Pick whose each shared name is, from the players who have it.");
                    }

                    bound[name] = picked;
                    break;
            }
        }

        await db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SavedAt != null).ExecuteDeleteAsync(cancellationToken);
        await UnclaimedPlayers.RemoveAsync(db, clubId, [.. bound.Values], cancellationToken);
        var now = clock.GetUtcNow();
        foreach (var name in added)
        {
            bound[name] = UnclaimedPlayers.Add(db, clubId, name, levels.TryGetValue(name, out var level) ? level : null, now);
        }

        db.PastResultPlayers.AddRange(bound.Select(b => new PastResultPlayer { UploadId = uploadId, Name = b.Key, PlayerId = b.Value }));
        await db.SaveChangesAsync(cancellationToken);
        await db.PastResultsUploads
            .Where(u => u.Id == uploadId)
            .ExecuteUpdateAsync(set => set.SetProperty(u => u.SavedAt, now), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>What the Admin said for each name, as names are matched; said twice, the last counts.</summary>
    private static Dictionary<string, T> ByName<T>(IEnumerable<(string Name, T Value)> said)
    {
        var byName = new Dictionary<string, T>(StringComparer.OrdinalIgnoreCase);
        foreach (var (name, value) in said)
        {
            byName[PastResultNames.KeyOf(name)] = value;
        }

        return byName;
    }
}
