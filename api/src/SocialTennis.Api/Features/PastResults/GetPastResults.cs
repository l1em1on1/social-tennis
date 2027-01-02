using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>Names are matched as they are today, as the nightly run will (<see cref="PastResultNames"/>).</summary>
public static class GetPastResults
{
    public static async Task<Results<Ok<GetPastResultsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        Guid? socialId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId && (socialId == null || db.Socials.Any(s => s.ClubId == clubId && s.Id == socialId)), cancellationToken))
        {
            return TypedResults.NotFound();
        }

        // Rows, refusals and bound names are siblings: one query each, rather than one multiplying the others.
        var uploads = await db.PastResultsUploads
            .Where(u => u.ClubId == clubId && u.SocialId == socialId)
            .Select(u => new
            {
                u.Id,
                u.UploadedAt,
                Saved = u.SavedAt != null,
                Results = u.Results.Select(r => new { r.PlayedOn, r.Home, r.Away }).ToList(),
                Refused = u.Refusals
                    .OrderBy(r => r.Sheet)
                    .ThenBy(r => r.Row)
                    .Select(r => new PastResultRefusalSummary(r.Sheet, r.Row, r.Reason))
                    .ToList(),
                Bound = u.Players.Select(p => new { p.Name, p.PlayerId }).ToList(),
            })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
        var players = await ClubMembers.Rated(db)
            .Where(m => m.ClubId == clubId)
            .OrderBy(m => m.Player.Name)
            .Select(m => new PastResultNamePlayer(m.PlayerId, m.Player.Name, m.Player.User != null ? m.Player.User.Email : null, m.Level))
            .ToListAsync(cancellationToken);

        var named = players.ConvertAll(p => (p.PlayerId, p.Name));
        var earlier = uploads.Where(u => u.Saved).SelectMany(u => u.Bound).ToList();

        PastResultsSummary? SummaryOf(bool saved)
        {
            if (uploads.SingleOrDefault(u => u.Saved == saved) is not { } upload)
            {
                return null;
            }

            var names = saved
                ? new PastResultNames(named, upload.Bound.Select(b => (b.Name, b.PlayerId)))
                : PastResultNames.Asking(named, earlier.Select(b => (b.Name, b.PlayerId)));
            return Summary(upload.Id, upload.UploadedAt, [.. upload.Results.Select(r => (r.PlayedOn, r.Home.Concat(r.Away)))], upload.Refused, names, players);
        }

        var preview = SummaryOf(saved: false);
        return TypedResults.Ok(new GetPastResultsResponse(SummaryOf(saved: true), preview, preview is null ? [] : players, EarlierPicks(preview)));

        List<PastResultNamePick> EarlierPicks(PastResultsSummary? asking)
        {
            if (asking is null)
            {
                return [];
            }

            var undecided = asking.NewNames.Concat(asking.SharedNames.Select(s => s.Name)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            return
            [
                .. earlier
                    .Where(b => undecided.Contains(b.Name) && players.Any(p => p.PlayerId == b.PlayerId))
                    .Select(b => new PastResultNamePick(b.Name, b.PlayerId)),
            ];
        }
    }

    private static PastResultsSummary Summary(
        Guid id,
        DateTimeOffset uploadedAt,
        IReadOnlyList<(DateOnly PlayedOn, IEnumerable<string> Names)> results,
        IReadOnlyList<PastResultRefusalSummary> refused,
        PastResultNames names,
        IReadOnlyList<PastResultNamePlayer> players)
    {
        var named = results
            .SelectMany(r => r.Names)
            .Select(PastResultNames.KeyOf)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Order(StringComparer.OrdinalIgnoreCase)
            .ToList();
        return new PastResultsSummary(
            id,
            uploadedAt,
            results.Count,
            results.Count > 0 ? results.Min(r => r.PlayedOn) : null,
            results.Count > 0 ? results.Max(r => r.PlayedOn) : null,
            named.Count,
            named.Count(name => names.PlayerOf(name) is not null),
            [
                .. named
                    .Where(names.IsShared)
                    .Select(name => new SharedPastResultName(name, [.. players.Where(p => names.PlayersNamed(name).Contains(p.PlayerId))])),
            ],
            [.. named.Where(name => names.PlayersNamed(name).Count == 0 && names.PlayerOf(name) is null)],
            refused);
    }
}
