using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// By its id, so what's saved is the preview the Admin looked over, not one uploaded since. A shared name left unpicked
/// refuses the save, and so does giving one Player two names in the same game. Unclaimed Players from the upload before are kept for a name they still have, with their Levels.
/// </summary>
public static class SavePastResults
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid? socialId,
        Guid uploadId,
        SavePastResultsRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        await ClubRatingsLock.TakeAsync(db, clubId, cancellationToken);
        var upload = await db.PastResultsUploads
            .Where(u => u.Id == uploadId && u.ClubId == clubId && u.SocialId == socialId)
            .Select(u => new { u.SavedAt, Results = u.Results.ToList() })
            .SingleOrDefaultAsync(cancellationToken);
        if (upload is null)
        {
            return TypedResults.NotFound();
        }

        if (upload.SavedAt is not null)
        {
            return TypedResults.NoContent();
        }

        // A matching score can come from any Social in the club. Keep the same lock order as
        // account deletion and guest credit, from before the overlap check until the save commits.
        var socials = await db.Socials.Where(s => s.ClubId == clubId).OrderBy(s => s.Id)
            .Select(s => s.Id).ToListAsync(cancellationToken);
        foreach (var id in socials)
        {
            await SocialLock.TakeAsync(db, id, cancellationToken);
        }

        if (await PastResultsOverlap.FoundAsync(db, clubId, socialId, upload.Results, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.PastResultsOverlap, "The results overlap games already recorded.");
        }

        var players = await ClubMembers.Rated(db)
            .Where(m => m.ClubId == clubId)
            .Select(m => new { m.PlayerId, m.Player.Name, Unclaimed = m.Status == ClubMembershipStatus.Unclaimed })
            .ToListAsync(cancellationToken);
        var names = new PastResultNames(players.Select(p => (p.PlayerId, p.Name)), []);
        var unclaimed = players.Where(p => p.Unclaimed).Select(p => p.PlayerId).ToHashSet();
        var picks = ByName(request.Picks.Select(p => (p.Name, p.PlayerId)));
        var levels = ByName(request.Levels.Select(l => (l.Name, l.Level)));

        var bound = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);
        var added = new List<string>();
        foreach (var name in upload.Results.SelectMany(r => r.Home.Concat(r.Away)).Select(PastResultNames.KeyOf).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            switch (names.PlayersNamed(name))
            {
                case [] when picks.TryGetValue(name, out var known):
                    if (!players.Exists(p => p.PlayerId == known))
                    {
                        return Refusals.Conflict(RefusalCode.NotAClubMember, "A new name's pick isn't a Player of the Club.");
                    }

                    bound[name] = known;
                    break;
                case []:
                    added.Add(name);
                    break;
                case [var only]:
                    if (socialId != null || unclaimed.Contains(only))
                    {
                        bound[name] = only;
                    }

                    break;
                case var shared:
                    if (!picks.TryGetValue(name, out var picked) || !shared.Contains(picked))
                    {
                        return Refusals.Conflict(RefusalCode.SharedNameNotPicked, "A shared name has no pick, or one that doesn't share it.");
                    }

                    bound[name] = picked;
                    break;
            }
        }

        var chosen = new PastResultNames(players.Select(p => (p.PlayerId, p.Name)), bound.Select(b => (b.Key, b.Value)));
        if (upload.Results.Exists(chosen.HasOnePlayerTwice))
        {
            return Refusals.Conflict(RefusalCode.SamePlayerTwice, "A game has one Player under two names.");
        }

        await db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SocialId == socialId && u.SavedAt != null).ExecuteDeleteAsync(cancellationToken);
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

    /// <summary>As names are matched. Said twice, the last counts.</summary>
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
