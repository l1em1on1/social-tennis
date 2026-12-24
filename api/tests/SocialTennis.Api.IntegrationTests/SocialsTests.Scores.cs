using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Scores, for a Social that keeps them: games per side, entered by anyone in a game or its manager, final at
/// once and correctable; a round with a score keeps who played it; and up and down the river's later rounds, worked out
/// from the scores or added by picking players. Draws are shown as in <c>SocialsTests.Draw.cs</c>.
/// </summary>
public partial class SocialsTests
{
    private static Task<HttpResponseMessage> ScoreAsync(HttpClient client, Guid socialId, DateOnly date, Guid gameId, int side1, int side2, uint? version = null) =>
        client.PutAsJsonAsync($"/socials/{socialId}/sessions/{Iso(date)}/games/{gameId}/score", new { side1, side2, version });

    private static async Task ScoredAsync(HttpClient client, Guid socialId, DateOnly date, Guid gameId, int side1, int side2, uint? version = null) =>
        Assert.Equal(HttpStatusCode.NoContent, (await ScoreAsync(client, socialId, date, gameId, side1, side2, version)).StatusCode);

    /// <summary>
    /// A game added by places, with the round's places' version as the caller reads it now (the draw's, for a round it
    /// hasn't yet), unless given one read before.
    /// </summary>
    private static async Task<HttpResponseMessage> AddGameAsync(
        HttpClient client, Guid socialId, DateOnly date, int round, int court, int[] side1, int[] side2, int side1Games, int side2Games, int? version = null)
    {
        var draw = await DrawAsync(client, socialId, date);
        var placesVersion = version ?? draw.Rounds.FirstOrDefault(r => r.Round == round)?.PlacesVersion ?? draw.PlacesVersion;
        return await client.PostAsJsonAsync(
            $"/socials/{socialId}/sessions/{Iso(date)}/games", new { round, court, side1, side2, side1Games, side2Games, placesVersion });
    }

    private static async Task<SocialDrawGame> GameAsync(HttpClient client, Guid socialId, DateOnly date, int round, int court) =>
        (await DrawAsync(client, socialId, date)).Rounds.Single(r => r.Round == round).Games.Single(g => g.Court == court);

    private static async Task<Guid> GameIdAsync(HttpClient client, Guid socialId, DateOnly date, int round, int court) =>
        (await GameAsync(client, socialId, date, round, court)).Id;

    private static (int, int)? Of(SocialGameScore? score) => score is null ? null : (score.Side1, score.Side2);

    [Fact]
    public async Task With_Keep_scores_anyone_in_a_game_or_its_manager_enters_games_per_side_final_at_once_and_correctable()
    {
        // Seven members and a guest, Lou, on two courts: A and D against B and C, then E and Lou against F and G.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFG", "", ("keepScores", true));
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal("AD-BC | EL-FG", Show((await DrawAsync(manager, socialId, Today)).Rounds[0]));
        var first = await GameIdAsync(manager, socialId, Today, 1, 1);
        var lous = await GameIdAsync(manager, socialId, Today, 1, 2);

        // During or after the session, not before.
        await AssertRefusedAsync(await ScoreAsync(people['A'].Client, socialId, Today, first, 6, 4), "session-not-started");
        Assert.False((await GameAsync(people['A'].Client, socialId, Today, 1, 1)).CanScore);
        factory.Clock.Now = London(Today, 19, 15);

        // Someone in the game enters it, and it's final at once: everyone sees it, from either side.
        Assert.True((await GameAsync(people['A'].Client, socialId, Today, 1, 1)).CanScore);
        Assert.False((await GameAsync(people['A'].Client, socialId, Today, 1, 2)).CanScore);
        await ScoredAsync(people['A'].Client, socialId, Today, first, 6, 4);
        var game = await GameAsync(people['E'].Client, socialId, Today, 1, 1);
        Assert.Equal(((int, int)?)(6, 4), Of(game.Score));
        var b = (await YourAsync(people['B'], socialId, Today)).Rounds[0];
        Assert.Equal((first, 2, ((int, int)?)(6, 4), true), (b.GameId, b.Side, Of(b.Score), b.CanScore));
        Assert.True((await DrawAsync(manager, socialId, Today)).Rounds[0].Scored);

        // Someone else in it corrects it, from the score they read; two at once, the second is told (ADR-0018).
        await AssertRefusedAsync(await ScoreAsync(people['B'].Client, socialId, Today, first, 4, 6), "score-changed");
        await AssertRefusedAsync(await ScoreAsync(people['B'].Client, socialId, Today, first, 4, 6, game.Score!.Version + 1), "score-changed");
        await ScoredAsync(people['B'].Client, socialId, Today, first, 4, 6, game.Score!.Version);
        await AssertRefusedAsync(await ScoreAsync(people['A'].Client, socialId, Today, first, 6, 3, game.Score!.Version), "score-changed");
        // The same score again changes nothing, version or none.
        var corrected = (await GameAsync(manager, socialId, Today, 1, 1)).Score!;
        await ScoredAsync(people['C'].Client, socialId, Today, first, 4, 6);
        Assert.Equal(corrected, (await GameAsync(manager, socialId, Today, 1, 1)).Score);

        // Someone not in the game can't; nor can anyone outside the Club. A guest has no account: the others in their
        // game enter it, or its manager.
        var notInGame = await ScoreAsync(people['E'].Client, socialId, Today, first, 6, 0);
        Assert.Equal(HttpStatusCode.Forbidden, notInGame.StatusCode);
        Assert.Equal("not-in-game", await ProblemTypeAsync(notInGame));
        var outsider = await factory.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await ScoreAsync(outsider, socialId, Today, first, 6, 0)).StatusCode);
        await ScoredAsync(people['F'].Client, socialId, Today, lous, 3, 6);
        var lousScore = (await GameAsync(manager, socialId, Today, 1, 2)).Score!;
        await ScoredAsync(manager, socialId, Today, lous, 2, 6, lousScore.Version);
        Assert.Equal(((int, int)?)(2, 6), Of((await GameAsync(people['E'].Client, socialId, Today, 1, 2)).Score));

        // Games per side, from 0; a level score is fine outside the river.
        Assert.Equal(["side1"], await ErrorKeysAsync(await ScoreAsync(manager, socialId, Today, first, 100, 2)));
        Assert.Equal(["side2"], await ErrorKeysAsync(await ScoreAsync(manager, socialId, Today, first, 2, -1)));
        Assert.Equal(HttpStatusCode.NotFound, (await ScoreAsync(manager, socialId, Today, Guid.NewGuid(), 6, 4)).StatusCode);
        await ScoredAsync(manager, socialId, Today, await GameIdAsync(manager, socialId, Today, 2, 1), 5, 5);

        // After the session, and after its Social has ended, the weeks played still take them.
        (await manager.PostAsync($"/socials/{socialId}/end", null)).EnsureSuccessStatusCode();
        factory.Clock.Now = London(Today.AddDays(1), 9);
        await ScoredAsync(people['A'].Client, socialId, Today, (await YourAsync(people['A'], socialId, Today)).Rounds[2].GameId, 6, 1);

        // A Social that keeps no scores takes none.
        var plain = await CreatedAsync(manager, clubId, Settings("No Scores", Weekdays.Of(Today.AddDays(1))));
        foreach (var letter in "ABCD")
        {
            await RepliedAsync(people[letter], plain.Id, Today.AddDays(1), "In");
        }

        await MadeDrawAsync(manager, plain.Id, Today.AddDays(1));
        factory.Clock.Now = London(Today.AddDays(1), 19, 30);
        var plainGame = await GameAsync(people['A'].Client, plain.Id, Today.AddDays(1), 1, 1);
        Assert.False(plainGame.CanScore);
        await AssertRefusedAsync(await ScoreAsync(people['A'].Client, plain.Id, Today.AddDays(1), plainGame.Id, 6, 4), "no-scores");
    }

    [Fact]
    public async Task Once_a_round_has_a_score_a_change_to_the_list_leaves_it_as_it_was_played()
    {
        // Eight drawn on two courts, the guest Lou among them, and I waiting.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFG", "", ("keepScores", true));
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await RepliedAsync(await MemberAsync(manager, clubId, "Ivy"), socialId, Today, "In");
        await MadeDrawAsync(manager, socialId, Today);
        var drawn = await RoundsAsync(manager, socialId, Today);

        // Round 1 has a score; then C and Lou can't stay, and are taken off on the night. Ivy, waiting, is given C's
        // place, in the rounds still to score; Lou's is left empty.
        factory.Clock.Now = London(Today, 19, 25);
        await ScoredAsync(people['A'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 1), 6, 4);
        (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "C"))).EnsureSuccessStatusCode();
        (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "Lou Guest"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 3, await EntryOfAsync(manager, socialId, Today, "Ivy"))).StatusCode);

        var draw = await DrawAsync(people['A'].Client, socialId, Today);
        Assert.Equal(drawn[0], Show(draw.Rounds[0]));
        Assert.Equal([true, false, false, false, false, false], draw.Rounds.Select(r => r.Scored));
        Assert.Equal([.. drawn.Skip(1).Select(r => r.Replace('C', 'I').Replace('L', '.'))], draw.Rounds.Skip(1).Select(Show));
        var lou = draw.Rounds[0].Games.SelectMany(g => g.Side1.Concat(g.Side2)).Single(p => p.Name == "Lou Guest");
        Assert.Equal((true, false, (Guid?)null), (lou.Guest, lou.Empty, lou.EntryId));
        // C played round 1, and still has it; the draw's places now are Ivy's and an empty one.
        Assert.Equal([1], (await YourAsync(people['C'], socialId, Today)).Rounds.Select(r => r.Round));
        Assert.Equal(["Ivy", null], draw.Places.Where(p => p.Place is 3 or 8).Select(p => p.Name));

        // Round 1's names stay with its places, so its manager's swap in it moves them: the manager can always override.
        Assert.Equal(HttpStatusCode.NoContent, (await SwapAsync(manager, socialId, Today, 1, 1, 2)).StatusCode);
        Assert.Equal(drawn[0].Replace('A', '*').Replace('B', 'A').Replace('*', 'B'), (await RoundsAsync(manager, socialId, Today))[0]);
    }

    [Fact]
    public async Task In_the_river_the_next_rounds_courts_and_pairs_follow_from_the_scores_and_a_game_cant_end_level()
    {
        // Eight on two courts, by level: A and D against B and C on court 1, E and H against F and G on court 2.
        var (_, manager, socialId, people) = await DrawingAsync(
            "ABCDEFGH", "", ("keepScores", true), ("format", "UpAndDownTheRiver"), ("riverStart", "ByLevel"));
        await MadeDrawAsync(manager, socialId, Today);
        factory.Clock.Now = London(Today, 19, 15);
        var (top, bottom) = (await GameIdAsync(manager, socialId, Today, 1, 1), await GameIdAsync(manager, socialId, Today, 1, 2));

        // One court in: round 2 waits for the other.
        await ScoredAsync(people['A'].Client, socialId, Today, top, 6, 4);
        Assert.Equal(["AD-BC | EH-FG"], await RoundsAsync(manager, socialId, Today));

        // Level on court is settled on court, then the score goes in.
        Assert.Equal(["side2"], await ErrorKeysAsync(await ScoreAsync(people['E'].Client, socialId, Today, bottom, 5, 5)));
        await ScoredAsync(people['E'].Client, socialId, Today, bottom, 6, 5);

        // A and D stay on court 1, and E and H, court 2's winners, come up; B and C go down to court 2 with F and G.
        // Each pair splits.
        Assert.Equal(["AD-BC | EH-FG", "AH-DE | BG-CF"], await RoundsAsync(manager, socialId, Today));
        var a = (await YourAsync(people['A'], socialId, Today)).Rounds[1];
        Assert.Equal((2, 1, "H"), (a.Round, a.Court, a.Partner!.Name));

        // Corrected so B and C won court 1: round 2 has no score yet, so it's worked out again.
        var version = (await GameAsync(manager, socialId, Today, 1, 1)).Score!.Version;
        await ScoredAsync(people['B'].Client, socialId, Today, top, 4, 6, version);
        Assert.Equal(["AD-BC | EH-FG", "BH-CE | AG-DF"], await RoundsAsync(manager, socialId, Today));

        // Once round 2 has a score, a correction to round 1 leaves it as it was played.
        await ScoredAsync(people['B'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 2, 1), 6, 2);
        version = (await GameAsync(manager, socialId, Today, 1, 1)).Score!.Version;
        await ScoredAsync(manager, socialId, Today, top, 6, 4, version);
        Assert.Equal(["AD-BC | EH-FG", "BH-CE | AG-DF"], await RoundsAsync(manager, socialId, Today));

        // Round 2's other court in, and round 3 follows, on to the last round.
        await ScoredAsync(people['A'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 2, 2), 6, 3);
        Assert.Equal("AH-BG | CF-DE", (await RoundsAsync(manager, socialId, Today))[2]);
        for (var round = 3; round <= 6; round++)
        {
            foreach (var court in new[] { 1, 2 })
            {
                await ScoredAsync(manager, socialId, Today, await GameIdAsync(manager, socialId, Today, round, court), 6, court);
            }
        }

        var draw = await DrawAsync(manager, socialId, Today);
        Assert.Equal(6, draw.Rounds.Count);
        Assert.All(draw.Rounds, round => Assert.Equal("ABCDEFGH", string.Concat(Show(round).Where(char.IsLetter).Order())));
    }

    [Fact]
    public async Task In_the_river_the_singles_court_is_outside_it_takes_a_level_score_and_passes_in_turns()
    {
        // Ten on three courts: two of the river, by level, and a singles court beside it for I and J, who ticked, as C and
        // F did.
        var (_, manager, socialId, people) = await DrawingAsync(
            "ABCDEFGHIJ", "CFIJ", ("keepScores", true), ("singles", "Allowed"), ("format", "UpAndDownTheRiver"), ("riverStart", "ByLevel"));
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal(["AD-BC | EH-FG | I-J"], await RoundsAsync(manager, socialId, Today));
        factory.Clock.Now = London(Today, 19, 15);

        // The singles court is outside the river: a level score is fine there, and it holds nothing up.
        await ScoredAsync(people['I'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 3), 4, 4);
        await ScoredAsync(people['A'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 1), 6, 4);
        Assert.Single(await RoundsAsync(manager, socialId, Today));
        await ScoredAsync(people['F'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 2), 3, 6);

        // C and F, who ticked and haven't had a turn, go on it; I and J come off it into the places they'd have had in
        // the river: I up to court 1 for F, J on court 2 for C.
        Assert.Equal("AI-DG | BH-EJ | C-F", (await RoundsAsync(manager, socialId, Today))[1]);
    }

    [Fact]
    public async Task A_game_picked_before_the_list_changed_is_refused_even_once_its_round_has_a_score()
    {
        // Eight in the river on two courts, and I waiting. Round 1's scores are in, so round 2 is worked out:
        // A and H against D and E, then B and G against C and F.
        var (_, manager, socialId, people) = await DrawingAsync(
            "ABCDEFGHI", "", ("keepScores", true), ("format", "UpAndDownTheRiver"), ("riverStart", "ByLevel"));
        await MadeDrawAsync(manager, socialId, Today);
        factory.Clock.Now = London(Today, 19, 25);
        await ScoredAsync(people['A'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 1), 6, 4);
        await ScoredAsync(people['E'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 2), 6, 5);
        Assert.Equal("AH-DE | BG-CF", (await RoundsAsync(manager, socialId, Today))[1]);

        // B opens "Add a game" for round 2, with C in place 3. Then C is taken off and I given place 3, and round 2's
        // first score keeps it that way.
        var read = (await DrawAsync(people['B'].Client, socialId, Today)).Rounds[1].PlacesVersion;
        (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "C"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 3, await EntryOfAsync(manager, socialId, Today, "I"))).StatusCode);
        await ScoredAsync(people['A'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 2, 1), 6, 2);

        // B's game with C, from that read, isn't saved under I's name.
        await AssertRefusedAsync(await AddGameAsync(people['B'].Client, socialId, Today, 2, 2, [2, 7], [3, 6], 2, 6, read), "draw-changed");
        Assert.Equal("AH-DE | BG-IF", (await RoundsAsync(manager, socialId, Today))[1]);

        // Read again, round 2 has I in place 3. Then D, who played round 2, has to go: round 2 is kept, so who played it
        // hasn't changed, and the game goes in as B sees it.
        read = (await DrawAsync(people['B'].Client, socialId, Today)).Rounds[1].PlacesVersion;
        (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "D"))).EnsureSuccessStatusCode();
        Assert.Equal(read, (await DrawAsync(people['B'].Client, socialId, Today)).Rounds[1].PlacesVersion);
        Assert.Equal(HttpStatusCode.Created, (await AddGameAsync(people['B'].Client, socialId, Today, 2, 2, [2, 7], [3, 6], 2, 6, read)).StatusCode);
        Assert.Equal(((int, int)?)(2, 6), Of((await GameAsync(manager, socialId, Today, 2, 2)).Score));
        Assert.Equal("AH-DE | BG-IF", (await RoundsAsync(manager, socialId, Today))[1]);
    }

    [Fact]
    public async Task In_the_river_a_game_is_added_by_picking_its_players_when_the_scores_go_in_later()
    {
        // Eight drawn on two courts, and Ivy waiting.
        var (clubId, manager, socialId, people) = await DrawingAsync(
            "ABCDEFGHI", "", ("keepScores", true), ("format", "UpAndDownTheRiver"), ("riverStart", "ByLevel"));
        await MadeDrawAsync(manager, socialId, Today);
        // A side by its players' places in the draw: A to H hold places 1 to 8, in list order; Ivy, waiting, holds none.
        static int[] Side(string letters) => [.. letters.Select(letter => letter - 'A' + 1)];

        // Late in the night, A puts in court 1's score: court 2's isn't in, so there's no round 2 to score.
        factory.Clock.Now = London(Today, 20, 40);
        await ScoredAsync(people['A'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 1), 6, 4);
        Assert.Single((await DrawAsync(manager, socialId, Today)).Rounds);
        Assert.True((await DrawAsync(manager, socialId, Today)).CanAddGames);
        Assert.True((await DrawAsync(people['A'].Client, socialId, Today)).CanAddGames);
        Assert.False((await DrawAsync(people['I'].Client, socialId, Today)).CanAddGames);

        // So A adds the game they played in round 2, by its players. What they can't add: one they weren't in, someone
        // not in the draw, a level score, a court or round the draw hasn't, or a side of one on a doubles court.
        var notIn = await AddGameAsync(people['C'].Client, socialId, Today, 2, 1, Side("AH"), Side("DE"), 6, 3);
        Assert.Equal((HttpStatusCode.Forbidden, "not-in-game"), (notIn.StatusCode, await ProblemTypeAsync(notIn)));
        await AssertRefusedAsync(await AddGameAsync(people['A'].Client, socialId, Today, 2, 1, Side("AI"), Side("DE"), 6, 3), "not-in-the-draw");
        Assert.Equal(["side2Games"], await ErrorKeysAsync(await AddGameAsync(people['A'].Client, socialId, Today, 2, 1, Side("AH"), Side("DE"), 5, 5)));
        Assert.Equal(["court"], await ErrorKeysAsync(await AddGameAsync(people['A'].Client, socialId, Today, 2, 3, Side("AH"), Side("DE"), 6, 3)));
        Assert.Equal(["round"], await ErrorKeysAsync(await AddGameAsync(people['A'].Client, socialId, Today, 7, 1, Side("AH"), Side("DE"), 6, 3)));
        Assert.Equal(["side1"], await ErrorKeysAsync(await AddGameAsync(people['A'].Client, socialId, Today, 2, 1, Side("A"), Side("D"), 6, 3)));
        Assert.Equal(["side2"], await ErrorKeysAsync(await AddGameAsync(people['A'].Client, socialId, Today, 2, 1, Side("AH"), Side("AE"), 6, 3)));
        Assert.Equal(HttpStatusCode.Created, (await AddGameAsync(people['A'].Client, socialId, Today, 2, 1, Side("AH"), Side("DE"), 6, 3)).StatusCode);
        Assert.Equal(["AD-BC | EH-FG", "AH-DE"], await RoundsAsync(manager, socialId, Today));
        Assert.Equal(((int, int)?)(6, 3), Of((await GameAsync(people['H'].Client, socialId, Today, 2, 1)).Score));

        // C has to go before the last round, so its manager takes C off and gives C's place to I, who was waiting. A
        // game picked from the draw as it was before, for a round with no score, isn't saved under I's name.
        var before = (await DrawAsync(people['A'].Client, socialId, Today)).PlacesVersion;
        (await TakeOffAsync(manager, socialId, Today, await EntryOfAsync(manager, socialId, Today, "C"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await GivePlaceAsync(manager, socialId, Today, 3, await EntryOfAsync(manager, socialId, Today, "I"))).StatusCode);
        await AssertRefusedAsync(
            await AddGameAsync(people['A'].Client, socialId, Today, 4, 1, Side("AC"), Side("DE"), 6, 3, before), "draw-changed");
        Assert.Equal(2, (await DrawAsync(manager, socialId, Today)).Rounds.Count);

        // The next morning, court 2's round 1 score goes in: round 2 has a score already, so nothing is worked out over it.
        factory.Clock.Now = London(Today.AddDays(1), 9);
        await ScoredAsync(people['E'].Client, socialId, Today, await GameIdAsync(manager, socialId, Today, 1, 2), 6, 5);
        Assert.Equal(["AD-BC | EH-FG", "AH-DE"], await RoundsAsync(manager, socialId, Today));
        await AssertRefusedAsync(await AddGameAsync(people['D'].Client, socialId, Today, 2, 1, Side("AD"), Side("EH"), 6, 3), "game-scored");

        // Round 2 has a score, so it keeps who held its places, C among them, and says so; F adds the game they played
        // with C in it, by the places as they were in that round.
        var draw = await DrawAsync(people['F'].Client, socialId, Today);
        Assert.Equal(("C", "I"), (draw.Rounds[1].Places[2].Name, draw.Places[2].Name));
        Assert.Equal(HttpStatusCode.Created, (await AddGameAsync(people['F'].Client, socialId, Today, 2, 2, Side("BG"), Side("CF"), 2, 6)).StatusCode);
        Assert.Equal("AH-DE | BG-CF", (await RoundsAsync(manager, socialId, Today))[1]);

        // Round 2 is whole, so round 3 is worked out from it: C's place won court 2 and goes up, and I holds it now. A
        // round without a score has no places of its own: they're the draw's.
        draw = await DrawAsync(manager, socialId, Today);
        var third = Show(draw.Rounds[2]);
        Assert.Equal(2, third.Split(" | ").Length);
        Assert.Contains("I", third.Split(" | ")[0], StringComparison.Ordinal);
        Assert.DoesNotContain("C", third, StringComparison.Ordinal);
        Assert.Empty(draw.Rounds[2].Places);

        // What was worked out isn't what was played: a game added in its place replaces the games it clashes with. Round 3
        // has no score yet, so its places are their holders now: I in C's.
        Assert.Equal(HttpStatusCode.Created, (await AddGameAsync(manager, socialId, Today, 3, 1, Side("AB"), Side("CD"), 6, 2)).StatusCode);
        Assert.Equal("AB-ID", (await RoundsAsync(manager, socialId, Today))[2]);

        // Only in the river: every round of the other formats is drawn.
        var redraw = await CreatedAsync(manager, clubId, With(Settings("Redraw", Weekdays.Of(Today.AddDays(1))), ("keepScores", true)));
        foreach (var letter in "ABCD")
        {
            await RepliedAsync(people[letter], redraw.Id, Today.AddDays(1), "In");
        }

        await MadeDrawAsync(manager, redraw.Id, Today.AddDays(1));
        factory.Clock.Now = London(Today.AddDays(1), 19, 30);
        Assert.False((await DrawAsync(manager, redraw.Id, Today.AddDays(1))).CanAddGames);
        await AssertRefusedAsync(await AddGameAsync(manager, redraw.Id, Today.AddDays(1), 2, 1, [1, 2], [3, 4], 6, 2), "not-the-river");
    }

    [Fact]
    public async Task A_guests_name_kept_with_a_round_they_played_is_forgotten_after_24_months_too()
    {
        var (clubId, manager) = await ClubAsync();
        factory.Clock.Now = start.AddMonths(-SocialReply.GuestNameMonths - 1);
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("keepScores", true)));
        var date = created.FirstDate;
        foreach (var name in new[] { "Old A", "Old B", "Old C" })
        {
            await RepliedAsync(await MemberAsync(manager, clubId, name), created.Id, date, "In");
        }

        (await AddGuestAsync(manager, created.Id, date, new { name = "Old Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, created.Id, date);
        factory.Clock.Now = London(date, 19, 10);
        await ScoredAsync(manager, created.Id, date, await GameIdAsync(manager, created.Id, date, 1, 1), 6, 4);
        (await TakeOffAsync(manager, created.Id, date, await EntryOfAsync(manager, created.Id, date, "Old Guest"))).EnsureSuccessStatusCode();
        factory.Clock.Now = start;

        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));

        var guest = (await DrawAsync(manager, created.Id, date)).Rounds[0].Games.SelectMany(g => g.Side1.Concat(g.Side2)).Single(p => p.Guest);
        Assert.Equal("Guest", guest.Name);
        Assert.Equal(
            [null],
            await InDatabaseAsync(db => db.SocialRoundPlaces.Where(k => k.SocialId == created.Id && k.PlayerId == null).Select(k => k.GuestName).ToListAsync()));
    }
}
