using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

public static class CreateChallenge
{
    public static async Task<Results<Created<CreateChallengeResponse>, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid playerId,
        CreateChallengeRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        Guid[] own = request.PartnerId is { } partnerId ? [playerId, partnerId] : [playerId];
        Guid[] named = [.. own, .. request.OpponentIds];

        // Each holder's admission lock, so nobody named can leave the Club meanwhile and stay in it (LeftChallenge). The
        // maker's own keeps two at once to the limit.
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var emails = await db.Players
            .Where(p => named.Contains(p.Id) && p.User != null)
            .Select(p => p.User!.Email)
            .ToListAsync(cancellationToken);
        await ClubAdmission.TakeEmailLocksAsync(db, emails, cancellationToken);

        var members = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId && named.Contains(m.PlayerId))
            .Select(m => new { m.PlayerId, m.Player.UserId, m.Club.TimeZone, m.Club.LetsChallengesCount })
            .ToListAsync(cancellationToken);
        if (members.SingleOrDefault(m => m.PlayerId == playerId && m.UserId == userId) is not { } maker)
        {
            return TypedResults.NotFound();
        }

        if (named.Distinct().Count() < named.Length)
        {
            return Refusals.Conflict(RefusalCode.SamePlayerTwice, "A Player is named twice.");
        }

        if (members.Count < named.Length)
        {
            return Refusals.Conflict(RefusalCode.NotAClubMember, "Someone named isn't a member of the Club.");
        }

        var now = clock.GetUtcNow();
        var today = ClubCalendar.DateOf(now, maker.TimeZone);
        if (ChallengeDates.Problem(request.Date, today) is { } problem)
        {
            return FieldErrors.Problem("date", problem);
        }

        if (request.Kind is ChallengeKind.Counts && !maker.LetsChallengesCount)
        {
            return Refusals.Conflict(RefusalCode.ChallengesDontCount, "The Club doesn't let its Challenges count toward Ratings.");
        }

        if (await ChallengeQueries.StillToPlay(db, now).CountAsync(c => c.CreatedById == playerId, cancellationToken)
            >= Challenge.MaxToCome)
        {
            return Refusals.Conflict(
                RefusalCode.TooManyChallenges, $"A Player can have made {Challenge.MaxToCome} Challenges still to come.");
        }

        var challenge = new Challenge
        {
            Id = Guid.NewGuid(),
            ClubId = clubId,
            Kind = request.Kind,
            Date = request.Date,
            StartTime = request.StartTime,
            Court = ChallengeDates.Court(request.Court),
            ScoreFormat = request.ScoreFormat,
            CreatedById = playerId,
            CreatedAt = now,
            Players =
            [
                .. members.Select(m => new ChallengePlayer
                {
                    PlayerId = m.PlayerId,
                    Side = own.Contains(m.PlayerId) ? 1 : 2,
                    AcceptedAt = m.UserId == userId ? now : null,
                }),
            ],
        };
        db.Challenges.Add(challenge);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(new ChallengeMade(challenge.Id), NotificationAudience.HoldersOf(named, clubId, userId));
        return TypedResults.Created($"/challenges/{challenge.Id}", new CreateChallengeResponse(challenge.Id));
    }
}
