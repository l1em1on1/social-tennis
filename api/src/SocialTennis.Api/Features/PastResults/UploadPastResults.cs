using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// Kept as the destination's preview, replacing any before: the nightly run counts nothing of it until it's saved.
/// </summary>
public static class UploadPastResults
{
    public static async Task<Results<Created<UploadPastResultsResponse>, ValidationProblem, NotFound>> HandleAsync(
        Guid clubId,
        Guid? socialId,
        IFormFile file,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var timeZone = await db.Clubs.Where(c => c.Id == clubId).Select(c => c.TimeZone).SingleOrDefaultAsync(cancellationToken);
        if (timeZone is null)
        {
            return TypedResults.NotFound();
        }

        if (file.Length > PastResultsWorkbook.MaxBytes)
        {
            return FileRefused($"This file is bigger than {PastResultsWorkbook.MaxBytes / 1_000_000:N0} MB, so it isn't one we can read.");
        }

        // In memory, since the reader looks at the archive twice; it's small (MaxBytes).
        using var copy = new MemoryStream();
        await file.CopyToAsync(copy, cancellationToken);
        var read = PastResultsWorkbook.ReadFrom(copy, ClubCalendar.Today(timeZone, clock));
        if (read.Problem is { } problem)
        {
            return FileRefused(problem);
        }

        var upload = new PastResultsUpload
        {
            Id = Guid.NewGuid(),
            ClubId = clubId,
            SocialId = socialId,
            UploadedAt = clock.GetUtcNow(),
            Results = [.. read.Results],
            Refusals = [.. read.Refusals],
        };
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        if (socialId != null && !await db.Socials.AnyAsync(s => s.Id == socialId && s.ClubId == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SocialId == socialId && u.SavedAt == null).ExecuteDeleteAsync(cancellationToken);
        db.PastResultsUploads.Add(upload);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        var location = $"/clubs/{clubId}/past-results" + (socialId == null ? "" : $"?socialId={socialId}");
        return TypedResults.Created(location, new UploadPastResultsResponse(upload.Id));
    }

    private static ValidationProblem FileRefused(string message) =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["file"] = [message] });
}
