using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// An Admin uploads a Club's Past results, its spreadsheet as the Club keeps it (<see cref="PastResultsWorkbook"/>): the
/// rows read, and the rows refused, are kept as the Club's preview, replacing any before, for the Admin to look over
/// and save (<see cref="SavePastResults"/>) or discard. The nightly run counts nothing of it until it's saved.
/// </summary>
/// <remarks>
/// A row's date is checked against the day it's uploaded in the Club's calendar (ADR-0016). A file that can't be read
/// at all, too big, not an .xlsx, or with neither sheet, is refused with a 400 naming <c>file</c>, and nothing is kept.
/// </remarks>
public static class UploadPastResults
{
    public static async Task<Results<Created<UploadPastResultsResponse>, ValidationProblem, NotFound>> HandleAsync(
        Guid clubId,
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
            UploadedAt = clock.GetUtcNow(),
            Results = [.. read.Results],
            Refusals = [.. read.Refusals],
        };
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        await db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SavedAt == null).ExecuteDeleteAsync(cancellationToken);
        db.PastResultsUploads.Add(upload);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.Created($"/clubs/{clubId}/past-results", new UploadPastResultsResponse(upload.Id));
    }

    private static ValidationProblem FileRefused(string message) =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["file"] = [message] });
}
