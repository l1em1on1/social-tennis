using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// A Club's Past results, for its Admin: the saved upload and the preview, each with its rows refused, and how its
/// names match the Club's members today, as the nightly run will match them (<see cref="PastResultNames"/>).
/// </summary>
public static class GetPastResults
{
    public static async Task<Results<Ok<GetPastResultsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        // Rows and refusals are siblings: one query each, rather than one multiplying the other.
        var uploads = await db.PastResultsUploads
            .Where(u => u.ClubId == clubId)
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
            })
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
        var members = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId)
            .Select(m => new { m.PlayerId, m.Player.Name })
            .ToListAsync(cancellationToken);
        var names = new PastResultNames(members.Select(m => (m.PlayerId, m.Name)));

        PastResultsSummary? SummaryOf(bool saved) =>
            uploads.SingleOrDefault(u => u.Saved == saved) is not { } upload
                ? null
                : Summary(upload.Id, upload.UploadedAt, [.. upload.Results.Select(r => (r.PlayedOn, r.Home.Concat(r.Away)))], upload.Refused, names);

        return TypedResults.Ok(new GetPastResultsResponse(SummaryOf(saved: true), SummaryOf(saved: false)));
    }

    private static PastResultsSummary Summary(
        Guid id,
        DateTimeOffset uploadedAt,
        IReadOnlyList<(DateOnly PlayedOn, IEnumerable<string> Names)> results,
        IReadOnlyList<PastResultRefusalSummary> refused,
        PastResultNames names)
    {
        var named = results
            .SelectMany(r => r.Names)
            .Select(PastResultNames.KeyOf)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        return new PastResultsSummary(
            id,
            uploadedAt,
            results.Count,
            results.Count > 0 ? results.Min(r => r.PlayedOn) : null,
            results.Count > 0 ? results.Max(r => r.PlayedOn) : null,
            named.Count,
            named.Count(name => names.PlayerOf(name) is not null),
            [.. named.Where(names.IsShared).Order(StringComparer.OrdinalIgnoreCase)],
            refused);
    }
}
