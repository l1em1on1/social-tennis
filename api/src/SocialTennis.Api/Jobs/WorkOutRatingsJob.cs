using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// Works out each Club's Rating for each of its members and unclaimed Players from every result in that Club, and stores
/// it on their membership, replacing last night's. Each Club on its own: its saved Past results, its scored League Games and
/// its Socials' scored games, replayed in date order from each member's Levels as they were given (<see cref="RatingReplay"/>).
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Who played</b> is what each Score kept: a League Game's Players as recorded with its Score, a Substitute
/// included (<see cref="GamePlayed"/>), and a Social round's holders once it had a score (<see cref="SocialRoundPlace"/>),
/// a guest by their name on the week's list, from the Level given them there, if any. A guest whose name has since been
/// taken off is someone new at 1,000.</item>
/// <item><b>Within a date,</b> Past results go first, by sheet and row, then League Games, by id, then each Social's
/// games by round and court, so the same results always give the same Ratings.</item>
/// <item><b>A Past result's names</b> are matched to the Player saving bound them to, and the rest to the Club's members
/// and unclaimed Players as they are at the run (<see cref="PastResultNames"/>), so a member's past games count from the
/// night their name in the app matches. A first Level counts from their first past game
/// (<see cref="RatingReplay.FirstLevelsBefore"/>).</item>
/// <item><b>A Social's games</b> count by its weight, as its managers set it (<see cref="RatingReplay.WeightOf"/>); one
/// that stopped keeping scores still has its scored games, and they still count by the weight it kept.</item>
/// </list>
/// A full replay each run, so a corrected or overridden Score changes the Ratings at the next one, with nothing to undo,
/// and running it twice, or late, gives the same. Only current members and unclaimed Players get one: a Player who has left, or asked and
/// not been let in yet, is replayed, and gets none. A Club whose run throws keeps last night's Ratings, and doesn't
/// stop the others (<see cref="JobItems"/>).
/// <para>
/// The same run works out each Social's own rating (<see cref="SocialRating"/>): that Social's scored games alone, all in
/// full, whatever its weight toward the Club's Rating, by a set of numbers of its own (<see cref="RatingFormula.Social"/>).
/// </para>
/// </remarks>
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

    /// <summary>Works out one Club's Ratings and stores them in one transaction: how many members got one.</summary>
    private async Task<int> RateAsync(Guid clubId, string timeZone, CancellationToken cancellationToken)
    {
        // Each member's Level as it is now: one saved after this read no longer matches, so the update below leaves
        // the Rating that save fitted.
        var members = await ClubMembers.Rated(db)
            .Where(m => m.ClubId == clubId)
            .Select(m => new { m.PlayerId, m.Level, m.Player.Name })
            .ToListAsync(cancellationToken);
        var levels = members.ToDictionary(m => m.PlayerId, m => m.Level);
        var past = await PastGamesAsync(clubId, members.Select(m => (m.PlayerId, m.Name)), cancellationToken);
        var socials = await SocialGamesAsync(clubId, cancellationToken);
        // Past results first: on a date they share, they came before the Club's own games.
        var games = past
            .Concat(await LeagueGamesAsync(clubId, cancellationToken))
            .Concat(socials.Select(s => s.Game));
        var given = RatingReplay.FirstLevelsBefore(await LevelsAsync(clubId, timeZone, cancellationToken), past).ToList();
        var ratings = RatingReplay.Replay(RatingFormula.Main, levels.Keys, games, given);

        // In one transaction, opened once the reads are done: a run that fails part-way leaves the Club with last
        // night's Ratings, not a mix of the two.
        //
        // One at a time: a member who leaves meanwhile is simply not there to update. One whose Level was saved
        // meanwhile keeps the Rating that save fitted, until the next run. The condition is on the row itself, so an
        // update that waits for a save's lock checks the Level the save wrote (PostgreSQL docs, "Read Committed
        // Isolation Level").
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var rated = 0;
        foreach (var (playerId, rating) in ratings)
        {
            var worked = RatingReplay.Stored(rating);
            var level = levels[playerId];
            rated += await db.ClubMemberships
                .Where(m => m.ClubId == clubId && m.PlayerId == playerId && m.Level == level)
                .ExecuteUpdateAsync(set => set.SetProperty(m => m.WorkedOutRating, worked), cancellationToken);
        }

        await StoreSocialRatingsAsync(clubId, SocialRatingsOf(clubId, socials, given), levels, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return rated;
    }

    /// <summary>
    /// Each Social's own ratings: its games alone, each in full, for everyone with one that counts, guests and those who
    /// have left included.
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
    /// Replaces the Club's Socials' ratings with these, for its members alone, in the caller's transaction. One worked
    /// out from a Level that has changed since <paramref name="levels"/> was read is fitted to the new one, as the save
    /// fitted the rating this replaces.
    /// </summary>
    private async Task StoreSocialRatingsAsync(
        Guid clubId, List<SocialRating> ratings, IReadOnlyDictionary<Guid, int?> levels, CancellationToken cancellationToken)
    {
        // Held until the commit, so nobody leaves between this read and their rating's insert, which would fail the
        // Club's run, and no Level is saved (MembershipLock takes the same lock; PostgreSQL docs, "Row-Level Locks").
        // By Player, so two runs at once take them in one order.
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

    /// <summary>
    /// The rows of the Past results the Club's Admin saved, in date order, then as they were on the spreadsheet, each name
    /// as it's bound or else as one of <paramref name="players"/>.
    /// </summary>
    private async Task<List<RatingGame>> PastGamesAsync(
        Guid clubId, IEnumerable<(Guid PlayerId, string Name)> players, CancellationToken cancellationToken)
    {
        var saved = db.PastResultsUploads.Where(u => u.ClubId == clubId && u.SavedAt != null).Select(u => u.Id);
        var bound = await db.PastResultPlayers
            .Where(b => saved.Contains(b.UploadId))
            .Select(b => new { b.Name, b.PlayerId })
            .ToListAsync(cancellationToken);
        var results = await db.PastResults
            .Where(r => saved.Contains(r.UploadId))
            .OrderBy(r => r.PlayedOn)
            .ThenBy(r => r.Sheet)
            .ThenBy(r => r.Row)
            .ToListAsync(cancellationToken);
        return [.. RatingReplay.PastGames(results, new PastResultNames(players, bound.Select(b => (b.Name, b.PlayerId))))];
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

    /// <summary>Every scored game of the Club's Socials, each with its Social, counting by that Social's weight.</summary>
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
            .Select(k => new { k.SocialId, k.Date, k.Round, k.Place, k.EntryId, k.PlayerId })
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
    /// Each Level the Club's managers gave, on its date in the Club's calendar, in the order given; then each Level given
    /// a guest on a week of its Socials, as given before every game, by their name's id there, as their games know them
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
