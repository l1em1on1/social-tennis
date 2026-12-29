using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// A full replay each run, so a corrected Score changes the Ratings at the next one, with nothing to undo, and running
/// it twice, or late, gives the same.
/// Who played is what each Score kept: a guest whose name has since been taken off a week counts as someone new.
/// Within a date Past results go first, by destination, sheet and row, then League Games by id, then each Social's games by round
/// and court, so the same results always give the same Ratings. A Social that stopped keeping scores still counts its
/// scored games, by the weight it kept.
/// </summary>
public sealed class WorkOutRatingsJob(TennisDbContext db, ILogger<WorkOutRatingsJob> logger) : IJob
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
        // On a date they share, they came before the Club's own games.
        var games = past
            .Concat(await LeagueGamesAsync(clubId, cancellationToken))
            .Concat(socials.Select(s => s.Game)).ToList();
        var given = RatingReplay.FirstLevelsBefore(await LevelsAsync(clubId, timeZone, cancellationToken), past).ToList();
        var ratings = RatingReplay.Replay(RatingFormula.Main, levels.Keys, games, given);

        // Keep these figures with the rating from this same replay. A Social with no Club weight
        // can change its own rating, but contributes nothing to this one.
        var history = RatingReplay.ClubHistory(games);

        // A Level save can run during a replay. If the update waits for that row, PostgreSQL rechecks the Level
        // after the save commits, preserving the Rating fitted to the new Level (PostgreSQL docs, "Read Committed").
        var rated = 0;
        foreach (var (playerId, rating) in ratings)
        {
            var worked = RatingReplay.Stored(rating);
            var level = levels[playerId];
            var results = history.GetValueOrDefault(playerId);
            rated += await db.ClubMemberships
                .Where(m => m.ClubId == clubId && m.PlayerId == playerId && m.Level == level)
                .ExecuteUpdateAsync(set => set
                    .SetProperty(m => m.WorkedOutRating, worked)
                    .SetProperty(m => m.RatingResults, results.Count)
                    .SetProperty(m => m.LastRatedOn, results.Last), cancellationToken);
        }

        await StoreSocialRatingsAsync(clubId, SocialRatingsOf(clubId, socials, given), levels, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return rated;
    }

    /// <summary>
    /// Its games alone, each in full, for everyone with one that counts, guests and those who have left included.
    /// </summary>
    private static List<SocialRating> SocialRatingsOf(
        Guid clubId, IEnumerable<(Guid SocialId, RatingGame Game)> socials, IReadOnlyList<RatingLevel> given) =>
        [
            .. socials.GroupBy(s => s.SocialId, s => s.Game with { Weight = RatingReplay.SocialOwnWeight }).SelectMany(social =>
            {
                var counted = RatingReplay.GamesCounted(social);
                return RatingReplay.Replay(RatingFormula.Social, counted.Keys, social, given).Select(rating => new SocialRating
                {
                    SocialId = social.Key,
                    PlayerId = rating.Key,
                    ClubId = clubId,
                    Rating = RatingReplay.Stored(rating.Value),
                    Games = counted[rating.Key],
                });
            }),
        ];

    /// <summary>
    /// One worked out from a Level that has changed since the Levels were read is fitted to the new one, as the save
    /// fitted the rating this replaces.
    /// </summary>
    private async Task StoreSocialRatingsAsync(
        Guid clubId, List<SocialRating> ratings, IReadOnlyDictionary<Guid, int?> levels, CancellationToken cancellationToken)
    {
        // Held until the commit, so nobody leaves between this read and their rating's insert, which would fail the
        // Club's run, and no Level is saved (MembershipLock takes the same lock; PostgreSQL docs, "Row-Level Locks").
        var members = (await db.ClubMemberships
                .FromSql($"""SELECT * FROM "ClubMemberships" WHERE "ClubId" = {clubId} ORDER BY "PlayerId" FOR NO KEY UPDATE""")
                .AsNoTracking()
                .ToListAsync(cancellationToken))
            .Where(m => m.Status == ClubMembershipStatus.Active)
            .ToDictionary(m => m.PlayerId, m => m.Level);
        var stored = ratings.Where(r => members.ContainsKey(r.PlayerId)).ToList();
        foreach (var rating in stored)
        {
            rating.Rating = RatingReplay.Stored(
                RatingFormula.Social.Fit(rating.Rating, levels.GetValueOrDefault(rating.PlayerId), members[rating.PlayerId]));
        }

        await db.SocialRatings.Where(r => r.ClubId == clubId).ExecuteDeleteAsync(cancellationToken);
        db.SocialRatings.AddRange(stored);
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<List<RatingGame>> PastGamesAsync(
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
            select row).AsNoTracking().ToListAsync(cancellationToken);
        var names = bound.GroupBy(b => b.UploadId).ToDictionary(g => g.Key,
            g => new PastResultNames(players, g.Select(b => (b.Name, b.PlayerId))));
        var fallback = new PastResultNames(players, []);
        return [.. results.Select(row => RatingReplay.PastGame(row, names.GetValueOrDefault(row.UploadId, fallback)))];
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

    private async Task<List<(Guid SocialId, RatingGame Game)>> SocialGamesAsync(Guid clubId, CancellationToken cancellationToken)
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
