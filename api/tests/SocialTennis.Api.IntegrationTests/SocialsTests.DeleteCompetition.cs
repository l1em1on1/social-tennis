using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    [Fact]
    public async Task Account_deletion_skips_a_Social_removed_while_it_waited_for_the_lock()
    {
        var admin = await factory.AdminClientAsync();
        var (_, _, socialId, people) = await DrawingAsync("AB");
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var removal = await AdvisoryLocks.BeginAsync(db, AdvisoryLock.Social, socialId, CancellationToken.None);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        var account = admin.DeleteAsync($"/users/{people['A'].UserId}");
        await factory.WaitingOnAsync(holder);
        await db.Socials.Where(s => s.Id == socialId).ExecuteDeleteAsync();
        await removal.CommitAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await account).StatusCode);
    }

    [Fact]
    public async Task Deleting_a_League_removes_played_history_but_keeps_the_same_members_Social_and_its_results()
    {
        var admin = await factory.AdminClientAsync();
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var socialGame = await DrawnWithLouAsync(manager, socialId);
        var first = people['A'];
        var second = people['B'];
        var sub = people['C'];
        var gameId = await LeagueGameAsync(manager, clubId, first, second);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var game = await db.Games.Where(g => g.Id == gameId).Select(g => new { g.LeagueId, g.StageId }).SingleAsync();
        var leagueId = game.LeagueId;
        (await manager.PutAsJsonAsync($"/leagues/{leagueId}/confirm-scores", new { confirm = true })).EnsureSuccessStatusCode();
        (await manager.PutAsJsonAsync($"/games/{gameId}/substitutes/{second.PlayerId}", new { substituteId = sub.PlayerId }))
            .EnsureSuccessStatusCode();
        var playedOn = Iso(Today.AddDays(-6));
        var path = $"/games/{gameId}/players/{first.PlayerId}/score";
        (await first.Client.PostAsJsonAsync(path, new { playedOn, sets = Sets((6, 4), (6, 4)) })).EnsureSuccessStatusCode();
        var version = (await first.Client.GetFromJsonAsync<GetGameResponse>($"/games/{gameId}"))!.Score!.Version;
        (await first.Client.PutAsJsonAsync(path, new { playedOn, sets = Sets((6, 3), (6, 4)), version })).EnsureSuccessStatusCode();
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, socialGame, 6, 2);
        db.UserNotifications.Add(new UserNotification { UserId = second.UserId, GameId = gameId, Title = "Game", Lines = [], SentAt = factory.Clock.Now });
        await db.SaveChangesAsync();

        var target = $"/clubs/{clubId}/leagues/{leagueId}";
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.DeleteAsync(target)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync($"/clubs/{await NewClubAsync()}/leagues/{leagueId}")).StatusCode);
        Assert.True(await db.ScoreChanges.AnyAsync(c => c.GameId == gameId));
        Assert.True(await db.ScoreConfirmations.AnyAsync(c => c.GameId == gameId));
        // A score change already in progress must finish before its game can go.
        await using var scoring = await AdvisoryLocks.BeginAsync(db, AdvisoryLock.LeagueResults, leagueId, CancellationToken.None);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        var removing = admin.DeleteAsync(target);
        await factory.WaitingOnAsync(holder);
        await scoring.CommitAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await removing).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync(target)).StatusCode);
        Assert.False(await db.Leagues.AnyAsync(l => l.Id == leagueId));
        Assert.False(await db.LeagueParticipants.AnyAsync(p => p.LeagueId == leagueId));
        Assert.False(await db.Teams.AnyAsync(t => t.LeagueId == leagueId));
        Assert.False(await db.Stages.AnyAsync(s => s.LeagueId == leagueId));
        Assert.Null(await StageLadder.BuildAsync(db, game.StageId, DateTimeOffset.UtcNow, CancellationToken.None));
        Assert.False(await db.Games.AnyAsync(g => g.Id == gameId));
        Assert.False(await db.GameSubstitutes.AnyAsync(g => g.GameId == gameId));
        Assert.False(await db.Scores.AnyAsync(s => s.GameId == gameId));
        Assert.False(await db.ScoreChanges.AnyAsync(c => c.GameId == gameId));
        Assert.False(await db.ScoreConfirmations.AnyAsync(c => c.GameId == gameId));
        Assert.False(await db.UserNotifications.AnyAsync(n => n.GameId == gameId || n.LeagueId == leagueId));

        (await admin.PostAsync($"/clubs/{clubId}/recalculate-ratings", null)).EnsureSuccessStatusCode();
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
        Assert.Equal(1_564, (await WorkedOutAsync(manager, clubId))[first.PlayerId]);
    }

    [Fact]
    public async Task Deleting_a_Social_waits_for_ratings_and_removes_only_its_own_weeks_games_invitations_and_ratings()
    {
        var admin = await factory.AdminClientAsync();
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var other = await CreatedAsync(manager, clubId, Settings("Keep me"));
        var member = people['A'];
        await RepliedAsync(member, other.Id, Today, "In");
        await InvitedAsync(manager, socialId, member.PlayerId);
        var gameId = await DrawnWithLouAsync(manager, socialId);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, gameId, 6, 2);
        (await admin.PostAsync($"/clubs/{clubId}/recalculate-ratings", null)).EnsureSuccessStatusCode();

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        db.UserNotifications.Add(new UserNotification { UserId = member.UserId, SocialId = socialId, WeekDate = Today, Title = "Week", Lines = [], SentAt = factory.Clock.Now });
        await db.SaveChangesAsync();
        var target = $"/clubs/{clubId}/socials/{socialId}";
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.DeleteAsync(target)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync($"/clubs/{await NewClubAsync()}/socials/{socialId}")).StatusCode);
        Assert.True(await db.SocialRatings.AnyAsync(r => r.SocialId == socialId));
        Assert.True(await db.SocialInvitations.AnyAsync(i => i.SocialId == socialId));

        await using var replay = await ClubRatingsLock.BeginAsync(db, clubId, CancellationToken.None);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        var removing = admin.DeleteAsync(target);
        await factory.WaitingOnAsync(holder);
        await replay.CommitAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await removing).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync(target)).StatusCode);
        Assert.False(await db.Socials.AnyAsync(s => s.Id == socialId));
        Assert.False(await db.SocialInvitations.AnyAsync(i => i.SocialId == socialId));
        Assert.False(await db.SocialSessions.AnyAsync(s => s.SocialId == socialId));
        Assert.False(await db.SocialReplies.AnyAsync(r => r.SocialId == socialId));
        Assert.False(await db.SocialDraws.AnyAsync(d => d.SocialId == socialId));
        Assert.False(await db.SocialGames.AnyAsync(g => g.SocialId == socialId));
        Assert.False(await db.SocialRoundPlaces.AnyAsync(p => p.SocialId == socialId));
        Assert.False(await db.SocialRatings.AnyAsync(r => r.SocialId == socialId));
        Assert.False(await db.UserNotifications.AnyAsync(n => n.SocialId == socialId));
        Assert.True(await db.SocialReplies.AnyAsync(r => r.SocialId == other.Id && r.PlayerId == member.PlayerId));
        (await admin.PostAsync($"/clubs/{clubId}/recalculate-ratings", null)).EnsureSuccessStatusCode();
        Assert.Equal(1_500, (await WorkedOutAsync(manager, clubId))[member.PlayerId]);
    }
}
