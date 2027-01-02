using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// A full replay each run, so a corrected Score changes the Ratings at the next one, with nothing to undo, and running
/// it twice, or late, gives the same.
/// Who played is what each Score kept: a guest whose name has since been taken off a week counts as someone new.
/// A date's games are weighed together. They're still read in a fixed order, so the same results always add up to the
/// same Ratings. A Social that stopped keeping scores still counts its scored games, by the weight it kept.
/// </summary>
public sealed class WorkOutRatingsJob(TennisDbContext db, TimeProvider clock, ILogger<WorkOutRatingsJob> logger) : IJob
{
    public string Name => "work-out-ratings";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var clubs = await db.Clubs.OrderBy(c => c.Id).Select(c => new { c.Id, c.TimeZone }).ToListAsync(cancellationToken);
        var items = new JobItems(db, logger);
        var rated = 0;
        foreach (var club in clubs)
        {
            await items.RunAsync("Club", club.Id, async () => rated += await RateAsync(club.Id, club.TimeZone, cancellationToken), cancellationToken);
        }

        logger.LogInformation("Worked out the Ratings of {Rated} members in {Clubs} Clubs.", rated, clubs.Count);
        items.ThrowIfAnyFailed();
    }

    internal async Task<int> RateAsync(Guid clubId, string timeZone, CancellationToken cancellationToken)
    {
        await using var transaction = await ClubRatingsLock.BeginAsync(db, clubId, cancellationToken);

        var members = await ClubMembers.Rated(db)
            .Where(m => m.ClubId == clubId)
            .Select(m => new { m.PlayerId, m.Level, m.Player.Name })
            .ToListAsync(cancellationToken);
        var levels = members.ToDictionary(m => m.PlayerId, m => m.Level);
        var past = await PastGamesAsync(clubId, members.Select(m => (m.PlayerId, m.Name)), cancellationToken);
        var socials = await SocialGamesAsync(clubId, cancellationToken);
        var games = past.Select(p => p.Game)
            .Concat(await LeagueGamesAsync(clubId, cancellationToken))
            .Concat(await ChallengesAsync(clubId, cancellationToken))
            .Concat(socials.Select(s => s.Game)).ToList();
        var given = await LevelsAsync(clubId, timeZone, cancellationToken);
        // A Social with no Club weight can change its own rating, but contributes nothing to these.
        var doubles = Worked(GameKind.Doubles, levels.Keys, games, given);
        var singles = Worked(GameKind.Singles, levels.Keys, games, given);

        // A Level save can run during a replay. If the update waits for that row, PostgreSQL rechecks the Level
        // after the save commits, preserving the start the save gave (PostgreSQL docs, "Read Committed"). With
        // results the save gives none, so this replay's Rating stands.
        var rated = 0;
        foreach (var (playerId, level) in levels)
        {
            var ofDoubles = doubles[playerId];
            var ofSingles = singles[playerId];
            var played = ofDoubles.Results + ofSingles.Results > 0;
            rated += await db.ClubMemberships
                .Where(m => m.ClubId == clubId && m.PlayerId == playerId && (m.Level == level || played))
                .ExecuteUpdateAsync(set => set
                    .SetProperty(m => m.DoublesRating, ofDoubles.Rating)
                    .SetProperty(m => m.DoublesResults, ofDoubles.Results)
                    .SetProperty(m => m.DoublesLastRatedOn, ofDoubles.Last)
                    .SetProperty(m => m.SinglesRating, ofSingles.Rating)
                    .SetProperty(m => m.SinglesResults, ofSingles.Results)
                    .SetProperty(m => m.SinglesLastRatedOn, ofSingles.Last), cancellationToken);
        }

        await StoreSocialRatingsAsync(clubId, SocialRatingsOf(clubId, [.. past, .. socials], given), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return rated;
    }

    private static Dictionary<Guid, (int Rating, int Results, DateOnly? Last)> Worked(
        GameKind kind, IEnumerable<Guid> players, IReadOnlyList<RatingGame> games, IReadOnlyList<RatingLevel> given)
    {
        var history = RatingReplay.ClubHistory(kind, games);
        return RatingReplay.Replay(players, RatingReplay.Toward(kind, games), given).ToDictionary(
            rating => rating.Key,
            rating =>
            {
                var (count, last) = history.GetValueOrDefault(rating.Key);
                return (RatingReplay.Stored(rating.Value), count, last);
            });
    }

    /// <summary>
    /// Its doubles games alone, its Past results' included, each in full, for everyone with one that counts, guests and
    /// those who have left included. A game with no Social counts only for the Club.
    /// </summary>
    private static List<SocialRating> SocialRatingsOf(
        Guid clubId, IEnumerable<(Guid? SocialId, RatingGame Game)> games, IReadOnlyList<RatingLevel> given) =>
        [
            .. games.Where(s => s.SocialId != null && s.Game.Kind == GameKind.Doubles)
                .GroupBy(s => s.SocialId!.Value, s => s.Game with { Weight = RatingReplay.SocialOwnWeight }).SelectMany(social =>
            {
                var counted = RatingReplay.GamesCounted(social);
                return RatingReplay.Replay(counted.Keys, social, given).Select(rating => new SocialRating
                {
                    SocialId = social.Key,
                    PlayerId = rating.Key,
                    ClubId = clubId,
                    Rating = RatingReplay.Stored(rating.Value),
                    Games = counted[rating.Key],
                });
            }),
        ];

    private async Task StoreSocialRatingsAsync(Guid clubId, List<SocialRating> ratings, CancellationToken cancellationToken)
    {
        // Held until the commit, so nobody leaves between this read and their rating's insert, which would fail the
        // Club's run (MembershipLock takes the same lock; PostgreSQL docs, "Row-Level Locks").
        var members = (await db.ClubMemberships
                .FromSql($"""SELECT * FROM "ClubMemberships" WHERE "ClubId" = {clubId} ORDER BY "PlayerId" FOR NO KEY UPDATE""")
                .AsNoTracking()
                .ToListAsync(cancellationToken))
            .Where(m => m.Status == ClubMembershipStatus.Active)
            .Select(m => m.PlayerId)
            .ToHashSet();
        await db.SocialRatings.Where(r => r.ClubId == clubId).ExecuteDeleteAsync(cancellationToken);
        db.SocialRatings.AddRange(ratings.Where(r => members.Contains(r.PlayerId)));
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<List<(Guid? SocialId, RatingGame Game)>> PastGamesAsync(
        Guid clubId, IEnumerable<(Guid PlayerId, string Name)> players, CancellationToken cancellationToken)
    {
        var saved = db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SavedAt != null).Select(u => u.Id);
        var bound = await db.PastResultPlayers
            .Where(b => saved.Contains(b.UploadId))
            .Select(b => new { b.UploadId, b.Name, b.PlayerId })
            .ToListAsync(cancellationToken);
        // The club file precedes the Social files. Replacing a file changes its upload ID,
        // so use that only to find the bindings, never to break a tie on the same day.
        var results = await (
            from upload in db.PastResultsUploads
            where upload.ClubId == clubId && upload.SavedAt != null
            from row in upload.Results
            orderby row.PlayedOn, upload.SocialId != null, upload.SocialId, row.Sheet, row.Row
            select new { Row = row, upload.SocialId }).AsNoTracking().ToListAsync(cancellationToken);
        var names = bound.GroupBy(b => b.UploadId).ToDictionary(g => g.Key,
            g => new PastResultNames(players, g.Select(b => (b.Name, b.PlayerId))));
        var fallback = new PastResultNames(players, []);
        return [.. results.Select(r => (r.SocialId, RatingReplay.PastGame(r.Row, names.GetValueOrDefault(r.Row.UploadId, fallback))))];
    }

    private async Task<List<RatingGame>> LeagueGamesAsync(Guid clubId, CancellationToken cancellationToken)
    {
        var scores = await db.Scores
            .Where(s => s.Game.Stage.League.ClubId == clubId)
            .OrderBy(s => s.PlayedOn)
            .ThenBy(s => s.GameId)
            .Select(s => new { s.GameId, s.PlayedOn, s.Sets, s.Winner, s.Retired, s.Game.Stage.League.ScoreFormat })
            .ToListAsync(cancellationToken);
        var played = (await db.GamesPlayed
                .Where(p => p.Game.Stage.League.ClubId == clubId)
                .Select(p => new { p.GameId, p.Side, p.PlayerId })
                .ToListAsync(cancellationToken))
            .ToLookup(p => (p.GameId, p.Side), p => p.PlayerId);

        return
        [
            .. scores.Select(s =>
            {
                var (first, second) = Standings.GamesOf(s.ScoreFormat, s.Sets);
                return new RatingGame(
                    s.PlayedOn, [.. played[(s.GameId, 1)]], [.. played[(s.GameId, 2)]], s.Winner, first, second, s.Retired, RatingReplay.LeagueGameWeight);
            }),
        ];
    }

    /// <summary>Those made to count, whether or not the Club still lets new ones.</summary>
    private async Task<List<RatingGame>> ChallengesAsync(Guid clubId, CancellationToken cancellationToken)
    {
        var challenges = await ChallengeQueries.SeenByClub(db, clubId, clock.GetUtcNow())
            .Where(c => c.Kind == ChallengeKind.Counts)
            .AsNoTracking()
            .Include(c => c.Players)
            .Include(c => c.Score)
            .OrderBy(c => c.Date)
            .ThenBy(c => c.Id)
            .ToListAsync(cancellationToken);
        return
        [
            .. challenges.Select(c =>
            {
                IReadOnlyList<Guid> Played(int side) => [.. c.Players.Where(p => p.Side == side).Select(p => p.PlayerId).Order()];

                var score = c.Score!;
                var (first, second) = score.GamesOf(c.ScoreFormat);
                return new RatingGame(c.Date, Played(1), Played(2), score.Winner ?? 0, first, second, score.Retired, RatingReplay.ChallengeWeight);
            }),
        ];
    }

    private async Task<List<(Guid? SocialId, RatingGame Game)>> SocialGamesAsync(Guid clubId, CancellationToken cancellationToken)
    {
        var weights = await db.Socials
            .Where(s => s.ClubId == clubId)
            .Select(s => new { s.Id, s.RatingWeight })
            .ToDictionaryAsync(s => s.Id, s => RatingReplay.WeightOf(s.RatingWeight), cancellationToken);
        var socialIds = weights.Keys.ToList();
        var games = await db.SocialGames.AsNoTracking()
            .Where(g => socialIds.Contains(g.SocialId) && g.Side1Games != null)
            .OrderBy(g => g.Date)
            .ThenBy(g => g.SocialId)
            .ThenBy(g => g.Round)
            .ThenBy(g => g.Court)
            .ToListAsync(cancellationToken);
        // Only a round with a score keeps its holders, and a place nobody held has none.
        var held = await db.SocialRoundPlaces
            .Where(k => socialIds.Contains(k.SocialId))
            .Select(k => new { k.SocialId, k.Date, k.Round, k.Place, k.EntryId, PlayerId = k.PlayerId ?? k.CreditedPlayerId })
            .ToDictionaryAsync(
                k => (k.SocialId, k.Date, k.Round, k.Place),
                k => (Guid?)(SocialDrawing.HolderKey(k.EntryId, k.PlayerId) ?? Guid.NewGuid()),
                cancellationToken);

        return
        [
            .. games.Select(g =>
            {
                IReadOnlyList<Guid> Played(IReadOnlyList<int> places) =>
                    [.. places.Select(place => held.GetValueOrDefault((g.SocialId, g.Date, g.Round, place))).OfType<Guid>()];

                var (side1, side2) = g.Sides();
                return (g.SocialId, new RatingGame(
                    g.Date, Played(side1), Played(side2), g.Winner!.Value, g.Side1Games!.Value, g.Side2Games!.Value, Retired: false, weights[g.SocialId]));
            }),
        ];
    }

    /// <summary>
    /// A guest's Level is given as before every game, by their name's id on the week, as their games know them
    /// (<see cref="SocialDrawing.HolderKey"/>).
    /// </summary>
    private async Task<List<RatingLevel>> LevelsAsync(Guid clubId, string timeZone, CancellationToken cancellationToken) =>
        [
            .. (await db.LevelChanges
                .Where(c => c.ClubId == clubId)
                .OrderBy(c => c.ChangedAt)
                .ThenBy(c => c.Id)
                .Select(c => new { c.PlayerId, c.Level, c.ChangedAt })
                .ToListAsync(cancellationToken))
            .Select(c => new RatingLevel(c.PlayerId, c.Level, c.ChangedAt is { } at ? ClubCalendar.DateOf(at, timeZone) : null)),
            .. await db.SocialReplies
                .Where(r => r.GuestLevel != null && r.Session.Social.ClubId == clubId)
                .OrderBy(r => r.Id)
                .Select(r => new RatingLevel(r.Id, r.GuestLevel, null))
                .ToListAsync(cancellationToken),
        ];
}
