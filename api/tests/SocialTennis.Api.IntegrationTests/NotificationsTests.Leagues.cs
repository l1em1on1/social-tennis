using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Clubs and Leagues, under the bell only: who asks, the answer they get, and a League starting or moving on.</summary>
public partial class NotificationsTests
{
    private static async Task AskForLeagueAsync(Member player, Guid leagueId, Member? partner = null) =>
        (await player.Client.PostAsJsonAsync($"/leagues/{leagueId}/join-requests/{player.PlayerId}", new { partnerId = partner?.PlayerId }))
            .EnsureSuccessStatusCode();

    private static async Task AnswerAsync(HttpClient manager, Guid leagueId, Member player, string answer) =>
        (await manager.PutAsync($"/leagues/{leagueId}/join-requests/{player.PlayerId}/{answer}", null)).EnsureSuccessStatusCode();

    /// <summary>The one Notification of this title, once it's there.</summary>
    private static async Task<NotificationSummary> SeesAsync(HttpClient client, string title) =>
        (await InboxAsync(client, i => i.Notifications.Any(n => n.Title == title))).Notifications.Single(n => n.Title == title);

    /// <summary>Waits until this has gone, since what's told is read as it's sent, and answers who heard.</summary>
    private static async Task<Guid[]> ToldAsync(RecordingChannel channel, string title)
    {
        var until = DateTimeOffset.UtcNow.AddSeconds(30);
        while (!channel.Deliveries.Any(d => d.Message.Title == title))
        {
            Assert.True(DateTimeOffset.UtcNow < until, $"Nobody was told: {title}");
            await Task.Delay(TimeSpan.FromMilliseconds(20));
        }

        return UsersOf(channel.Deliveries.Single(d => d.Message.Title == title).Recipients);
    }

    /// <summary>The User as a League manager of the Club, who runs only the Leagues they're given.</summary>
    private static async Task MakeLeagueManagerAsync(HttpClient manager, Guid clubId, Member member) =>
        (await manager.PutAsync($"/clubs/{clubId}/league-managers/{member.UserId}", null)).EnsureSuccessStatusCode();

    /// <summary>Marks every Game of the open Stage not played, so it can close.</summary>
    private static async Task VoidAllAsync(Arranged game)
    {
        var ladder = (await game.Manager.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{game.LeagueId}/ladder"))!;
        foreach (var open in ladder.Divisions.SelectMany(d => d.Games))
        {
            (await game.Manager.PutAsync($"/games/{open.Id}/not-played", null)).EnsureSuccessStatusCode();
        }
    }

    /// <summary>Closes this Stage as it stands, and opens the next, a month on.</summary>
    private static async Task CloseAsync(Arranged game, int stage)
    {
        await VoidAllAsync(game);
        var ladder = (await game.Manager.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{game.LeagueId}/ladder"))!;
        var divisions = ladder.Divisions.Select(d => d.Standings.Select(s => s.TeamId).ToArray()).ToArray();
        (await game.Manager.PostAsJsonAsync(
            $"/leagues/{game.LeagueId}/close",
            new { divisions, joining = Array.Empty<Guid>(), nextStartDate = Day(7 + stage, 1), nextEndDate = Day(7 + stage, 31) }))
            .EnsureSuccessStatusCode();
    }

    private static async Task TurnLeaguesOffAsync(Member member) =>
        (await member.Client.PutAsJsonAsync("/notifications/preference/groups/Leagues", new { on = false })).EnsureSuccessStatusCode();

    /// <summary>The Player's Team withdraws, as a manager does it for a Team on the ladder.</summary>
    private static async Task WithdrawAsync(Factory factory, Arranged game, Member member)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var teamId = await scope.ServiceProvider.GetRequiredService<TennisDbContext>().LeagueParticipants
            .Where(p => p.LeagueId == game.LeagueId && p.PlayerId == member.PlayerId)
            .Select(p => p.TeamId)
            .SingleAsync();
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/teams/{teamId}/withdrawal", null)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Asking_to_join_a_League_tells_those_who_run_it_and_the_answer_tells_whoever_asked_and_neither_is_pushed()
    {
        var (inbox, push) = (new RecordingChannel(), new RecordingChannel(DeliveryChannel.Push));
        await using var factory = new Factory(true, inbox, push) { Leagues = true };
        var game = await GameAsync(factory, doubles: true);
        var ann = await MemberAsync(factory, game.Manager, game.ClubId, "Ann");
        var bob = await MemberAsync(factory, game.Manager, game.ClubId, "Bob");
        var cat = await MemberAsync(factory, game.Manager, game.ClubId, "Cat");
        // Lil runs this League; Max is a League manager too, but isn't given it.
        var lil = await MemberAsync(factory, game.Manager, game.ClubId, "Lil");
        var max = await MemberAsync(factory, game.Manager, game.ClubId, "Max");
        await MakeLeagueManagerAsync(game.Manager, game.ClubId, lil);
        await MakeLeagueManagerAsync(game.Manager, game.ClubId, max);
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/managers/{lil.UserId}", null)).EnsureSuccessStatusCode();
        Guid[] running = [.. new[] { await UserIdAsync(game.Manager), lil.UserId }.Order()];

        await AskForLeagueAsync(ann, game.LeagueId, partner: bob);
        Assert.Equal(running, await ToldAsync(inbox, "Ann is asking to join Summer Ladder with Bob"));
        await AnswerAsync(game.Manager, game.LeagueId, ann, "approval");
        Assert.Equal([ann.UserId], await ToldAsync(inbox, "Ann and Bob are in Summer Ladder"));
        // Again changes nothing, and tells nobody.
        await AnswerAsync(game.Manager, game.LeagueId, ann, "approval");

        await AskForLeagueAsync(cat, game.LeagueId);
        Assert.Equal(running, await ToldAsync(inbox, "Cat is asking to join Summer Ladder"));
        await AnswerAsync(lil.Client, game.LeagueId, cat, "rejection");
        await factory.DisposeAsync();

        Assert.Equal([cat.UserId], await ToldAsync(inbox, "Cat didn't get into Summer Ladder"));
        // These four, and that it started.
        Assert.Equal(5, inbox.Deliveries.Count(d => d.Message.Subject.LeagueId == game.LeagueId));
        Assert.Empty(push.Deliveries);
    }

    [Fact]
    public async Task In_the_app_a_request_to_join_a_League_goes_once_answered_and_the_answer_while_it_holds()
    {
        await using var factory = new Factory { Leagues = true };
        var game = await GameAsync(factory);
        var ann = await MemberAsync(factory, game.Manager, game.ClubId, "Ann");
        const string Asking = "Ann is asking to join Summer Ladder";
        const string No = "Ann didn't get into Summer Ladder";

        await AskForLeagueAsync(ann, game.LeagueId);
        await SeesAsync(game.Manager, Asking);
        await AnswerAsync(game.Manager, game.LeagueId, ann, "rejection");
        Assert.Equal(0, await CountAsync(game.Manager, Asking));
        Assert.Equal($"/leagues/{game.LeagueId}", (await SeesAsync(ann.Client, No)).Link!.Path);

        // Added after all, so the no doesn't hold.
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/participants/{ann.PlayerId}", null)).EnsureSuccessStatusCode();
        Assert.Equal(0, await CountAsync(ann.Client, No));
    }

    [Fact]
    public async Task Asking_to_withdraw_tells_those_who_run_the_League_until_its_answered_or_taken_back()
    {
        await using var factory = new Factory { Leagues = true };
        var game = await GameAsync(factory);
        var una = game.Members[0];
        var path = $"/leagues/{game.LeagueId}/players/{una.PlayerId}/withdrawal";

        (await una.Client.PostAsync(path, null)).EnsureSuccessStatusCode();
        var waiting = await SeesAsync(game.Manager, "Una is asking to withdraw from Summer Ladder");
        Assert.Equal($"/manage/leagues/{game.LeagueId}", waiting.Link!.Path);
        Assert.Equal("They're still in it until you answer.", waiting.Lines[0]);

        (await una.Client.DeleteAsync(path)).EnsureSuccessStatusCode();
        Assert.Equal(0, await CountAsync(game.Manager, waiting.Title));
    }

    [Fact]
    public async Task A_League_starting_and_each_new_Stage_tell_its_players_whoever_or_whatever_opens_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Leagues = true };
        var game = await GameAsync(factory);
        var players = Users([.. game.Members]);
        // In the Club, but not on the ladder.
        await MemberAsync(factory, game.Manager, game.ClubId, "Ann");

        await ToldAsync(channel, "Summer Ladder has started");
        await CloseAsync(game, 1);
        await ToldAsync(channel, "Summer Ladder is on to stage 2");
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Leagues
                .Where(l => l.Id == game.LeagueId)
                .ExecuteUpdateAsync(set => set.SetProperty(l => l.StageRoll, StageRoll.Automatic));
        }

        await VoidAllAsync(game);
        factory.Clock.Now = new DateTimeOffset(Year, 9, 5, 12, 0, 0, TimeSpan.Zero);
        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "auto-roll", CancellationToken.None));
        await factory.DisposeAsync();

        var stages = channel.Deliveries.Where(d => d.Message.Subject.LeagueId == game.LeagueId).ToList();
        Assert.Equal(
            ["Summer Ladder has started", "Summer Ladder is on to stage 2", "Summer Ladder is on to stage 3"], stages.Select(d => d.Message.Title));
        Assert.All(stages, stage => Assert.Equal(players, UsersOf(stage.Recipients)));
        Assert.Equal($"Stage 1: {When(7, 1)} to {When(7, 31)}", stages[0].Message.Lines[1]);
        Assert.Equal(new NotificationLink("See the league", $"/leagues/{game.LeagueId}"), stages[0].Message.Link);
    }

    [Fact]
    public async Task A_Stages_news_goes_once_the_Stage_closes_or_the_Players_Team_withdraws()
    {
        await using var factory = new Factory { Leagues = true };
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        const string Started = "Summer Ladder has started";
        const string Next = "Summer Ladder is on to stage 2";
        await SeesAsync(una.Client, Started);
        await SeesAsync(vic.Client, Started);

        // Off, so nothing replaces what Una was told before.
        await TurnLeaguesOffAsync(una);
        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);
        await CloseAsync(game, 1);
        await SeesAsync(vic.Client, Next);
        Assert.Equal(0, await CountAsync(una.Client, Started));

        await WithdrawAsync(factory, game, vic);
        Assert.Equal(0, await CountAsync(vic.Client, Next));
    }

    [Fact]
    public async Task A_Player_added_while_their_request_waits_hears_theyre_in_until_their_Team_withdraws()
    {
        await using var factory = new Factory { Leagues = true };
        var (game, ann) = await WaitingAsync(factory);
        const string LetIn = "Ann is in Summer Ladder";

        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/participants/{ann.PlayerId}", null)).EnsureSuccessStatusCode();
        await SeesAsync(ann.Client, LetIn);

        // Later on the ladder, her Team withdraws.
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Teams
                .Where(t => t.LeagueId == game.LeagueId && t.Members.Any(m => m.PlayerId == ann.PlayerId))
                .ExecuteUpdateAsync(set => set.SetProperty(t => t.WithdrawnAt, factory.Clock.Now));
        }

        Assert.Equal(0, await CountAsync(ann.Client, LetIn));
    }

    [Fact]
    public async Task A_pair_being_let_in_is_no_news_once_the_partner_has_gone()
    {
        await using var factory = new Factory { Leagues = true };
        var game = await GameAsync(factory, doubles: true);
        var ann = await MemberAsync(factory, game.Manager, game.ClubId, "Ann");
        var bob = await MemberAsync(factory, game.Manager, game.ClubId, "Bob");
        const string LetIn = "Ann and Bob are in Summer Ladder";
        await AskForLeagueAsync(ann, game.LeagueId, partner: bob);
        await AnswerAsync(game.Manager, game.LeagueId, ann, "approval");
        await SeesAsync(ann.Client, LetIn);

        (await game.Manager.DeleteAsync($"/leagues/{game.LeagueId}/participants/{bob.PlayerId}")).EnsureSuccessStatusCode();
        Assert.Equal(0, await CountAsync(ann.Client, LetIn));
    }

    [Fact]
    public async Task An_old_no_from_a_League_doesnt_come_back_once_a_Player_added_after_it_is_removed()
    {
        await using var factory = new Factory { Leagues = true };
        var (game, ann) = await WaitingAsync(factory);
        const string No = "Ann didn't get into Summer Ladder";
        await AnswerAsync(game.Manager, game.LeagueId, ann, "rejection");
        await SeesAsync(ann.Client, No);

        var place = $"/leagues/{game.LeagueId}/participants/{ann.PlayerId}";
        (await game.Manager.PutAsync(place, null)).EnsureSuccessStatusCode();
        (await game.Manager.DeleteAsync(place)).EnsureSuccessStatusCode();
        Assert.Equal(0, await CountAsync(ann.Client, No));
    }

    [Fact]
    public async Task An_old_no_from_a_League_doesnt_come_back_once_a_Player_swapped_in_after_it_is_swapped_out()
    {
        await using var factory = new Factory { Leagues = true };
        var game = await GameAsync(factory, doubles: true);
        var eve = await MemberAsync(factory, game.Manager, game.ClubId, "Eve");
        var fay = await MemberAsync(factory, game.Manager, game.ClubId, "Fay");
        const string No = "Eve didn't get into Summer Ladder";
        await AskForLeagueAsync(eve, game.LeagueId);
        await AnswerAsync(game.Manager, game.LeagueId, eve, "rejection");
        await SeesAsync(eve.Client, No);

        // Bob's place in his Team goes to Eve, then hers to Fay.
        var team = (await game.Manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{game.LeagueId}"))!.Teams
            .Single(t => t.PlayerIds.Contains(game.Members[1].PlayerId)).Id;
        await SwapAsync(game.Members[1], eve);
        await SwapAsync(eve, fay);
        Assert.Equal(0, await CountAsync(eve.Client, No));

        async Task SwapAsync(Member leaving, Member joining) =>
            (await game.Manager.PutAsJsonAsync(
                $"/leagues/{game.LeagueId}/teams/{team}/partner", new { leavingPlayerId = leaving.PlayerId, newPlayerId = joining.PlayerId }))
                .EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task An_old_no_from_a_Club_doesnt_come_back_once_a_Player_let_in_after_it_leaves()
    {
        await using var factory = new Factory { Leagues = true };
        var club = await JoiningAsync(factory);
        var (bob, bobId) = await AskAsync(factory, club.Id, "Bob");
        var no = $"Bob wasn't let into {club.Club.ClubName}";
        var member = $"/clubs/{club.Id}/members/{bobId}";
        (await club.Manager.DeleteAsync(member)).EnsureSuccessStatusCode();
        await SeesAsync(bob, no);

        (await factory.AskToJoinAsync(bob, club.Id, bobId)).EnsureSuccessStatusCode();
        (await ApproveAsync(club, bobId)).EnsureSuccessStatusCode();
        (await club.Manager.DeleteAsync(member)).EnsureSuccessStatusCode();
        Assert.Equal(0, await CountAsync(bob, no));
    }

    [Fact]
    public async Task An_old_yes_doesnt_come_back_with_a_later_no()
    {
        await using var factory = new Factory { Leagues = true };
        var (game, ann) = await WaitingAsync(factory);
        const string LetIn = "Ann is in Summer Ladder";
        await AnswerAsync(game.Manager, game.LeagueId, ann, "approval");
        await SeesAsync(ann.Client, LetIn);

        // Removed before she plays, she may ask again; off, so the no doesn't replace the yes.
        (await game.Manager.DeleteAsync($"/leagues/{game.LeagueId}/participants/{ann.PlayerId}")).EnsureSuccessStatusCode();
        await TurnLeaguesOffAsync(ann);
        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);
        await AskForLeagueAsync(ann, game.LeagueId);
        await AnswerAsync(game.Manager, game.LeagueId, ann, "rejection");

        Assert.Equal(0, await CountAsync(ann.Client, LetIn));
    }

    [Fact]
    public async Task Being_let_into_a_League_is_no_news_once_it_has_ended()
    {
        await using var factory = new Factory { Leagues = true };
        var (game, ann) = await WaitingAsync(factory);
        const string LetIn = "Ann is in Summer Ladder";
        await AnswerAsync(game.Manager, game.LeagueId, ann, "approval");
        await SeesAsync(ann.Client, LetIn);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Stages
                .Where(s => s.LeagueId == game.LeagueId)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.ClosedAt, factory.Clock.Now));
        }

        Assert.Equal(0, await CountAsync(ann.Client, LetIn));
    }

    /// <summary>A League under way, and Ann, whose request to join it waits.</summary>
    private static async Task<(Arranged Game, Member Ann)> WaitingAsync(Factory factory)
    {
        var game = await GameAsync(factory);
        var ann = await MemberAsync(factory, game.Manager, game.ClubId, "Ann");
        await AskForLeagueAsync(ann, game.LeagueId);
        return (game, ann);
    }

    [Fact]
    public async Task A_Club_tells_whoever_asked_that_theyre_in_or_not_until_they_ask_again()
    {
        await using var factory = new Factory { Leagues = true };
        var club = await JoiningAsync(factory);
        var (ann, annId) = await AskAsync(factory, club.Id, "Ann");
        var (bob, bobId) = await AskAsync(factory, club.Id, "Bob");

        var no = $"Bob wasn't let into {club.Club.ClubName}";

        (await ApproveAsync(club, annId)).EnsureSuccessStatusCode();
        await SeesAsync(ann, $"Ann is in {club.Club.ClubName}");
        (await club.Manager.DeleteAsync($"/clubs/{club.Id}/members/{bobId}")).EnsureSuccessStatusCode();
        await SeesAsync(bob, no);
        // His sister's no is news of her own.
        var (_, beaId) = await AskAsync(factory, club.Id, "Bea", by: bob);
        (await club.Manager.DeleteAsync($"/clubs/{club.Id}/members/{beaId}")).EnsureSuccessStatusCode();
        var hers = $"Bea wasn't let into {club.Club.ClubName}";
        await SeesAsync(bob, hers);

        // Asked again, so the no is no news.
        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);
        (await factory.AskToJoinAsync(bob, club.Id, bobId)).EnsureSuccessStatusCode();
        Assert.Equal((0, 1), (await CountAsync(bob, no), await CountAsync(bob, hers)));
    }

    /// <summary>A Player as the Club's saved Past results make one, for a name nobody has.</summary>
    private static async Task<Guid> UnclaimedPlayerAsync(Factory factory, Guid clubId)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var player = new Player { Id = Guid.NewGuid(), Name = "Nell Oak", CreatedAt = factory.Clock.Now };
        player.Memberships.Add(new ClubMembership { ClubId = clubId, Status = ClubMembershipStatus.Unclaimed, RequestedAt = factory.Clock.Now });
        db.Players.Add(player);
        await db.SaveChangesAsync();
        return player.Id;
    }

    [Theory]
    [InlineData("approved")]
    [InlineData("invited")]
    [InlineData("added")]
    [InlineData("given an unclaimed player")]
    public async Task Each_Player_who_waited_hears_theyre_in_however_the_manager_lets_them_in(string how)
    {
        await using var factory = new Factory { Leagues = true };
        var club = await JoiningAsync(factory);
        var (ann, annId) = await AskAsync(factory, club.Id, "Ann");
        await AskAsync(factory, club.Id, "Ben", by: ann);
        var email = (await ann.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.Email;

        (await (how switch
        {
            "approved" => ApproveAsync(club, annId),
            "invited" => club.Manager.PostAsJsonAsync($"/clubs/{club.Id}/invites", new { email }),
            "given an unclaimed player" => club.Manager.PostAsJsonAsync(
                $"/clubs/{club.Id}/unclaimed-players/{await UnclaimedPlayerAsync(factory, club.Id)}/claim", new { email }),
            _ => club.Manager.PostAsJsonAsync($"/clubs/{club.Id}/players", new { name = "Ann", email }),
        })).EnsureSuccessStatusCode();

        await SeesAsync(ann, $"Ann is in {club.Club.ClubName}");
        await SeesAsync(ann, $"Ben is in {club.Club.ClubName}");
    }

    [Fact]
    public async Task An_old_request_to_join_doesnt_come_back_when_the_Player_asks_to_withdraw()
    {
        await using var factory = new Factory { Leagues = true };
        // Asked, and approved, before it starts.
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var leagueId = await ClubArrangements.CreateLeagueAsync(
            manager, clubId, ClubArrangements.ALeague(name: "Summer Ladder", startDate: Day(7, 1), endDate: Day(9, 30)));
        var ann = await MemberAsync(factory, manager, clubId, "Ann");
        var bob = await MemberAsync(factory, manager, clubId, "Bob");
        await AskForLeagueAsync(ann, leagueId);
        const string Asking = "Ann is asking to join Summer Ladder";
        await SeesAsync(manager, Asking);
        await AnswerAsync(manager, leagueId, ann, "approval");
        (await manager.PutAsync($"/leagues/{leagueId}/participants/{bob.PlayerId}", null)).EnsureSuccessStatusCode();
        var teams = (await manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!.Teams.Select(t => t.Id).ToArray();
        (await manager.PostAsJsonAsync(
            $"/leagues/{leagueId}/start", new { ladder = teams, divisions = new[] { teams.Length }, leftOut = Array.Empty<Guid>(), removed = Array.Empty<Guid>() }))
            .EnsureSuccessStatusCode();
        // Off, so nothing replaces what the manager was told before.
        (await manager.PutAsJsonAsync("/notifications/preference/groups/Managing", new { on = false })).EnsureSuccessStatusCode();
        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);

        (await ann.Client.PostAsync($"/leagues/{leagueId}/players/{ann.PlayerId}/withdrawal", null)).EnsureSuccessStatusCode();

        Assert.Equal(0, await CountAsync(manager, Asking));
    }

    [Fact]
    public async Task A_member_removed_from_a_Club_is_told_nothing_since_they_asked_for_nothing()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Leagues = true };
        var club = await JoiningAsync(factory);
        var (_, annId) = await AskAsync(factory, club.Id, "Ann");
        (await ApproveAsync(club, annId)).EnsureSuccessStatusCode();
        var letIn = $"Ann is in {club.Club.ClubName}";
        await ToldAsync(channel, letIn);

        // Approved again, then removed.
        (await ApproveAsync(club, annId)).EnsureSuccessStatusCode();
        (await club.Manager.DeleteAsync($"/clubs/{club.Id}/members/{annId}")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal(letIn, Assert.Single(channel.Deliveries).Message.Title);
    }

    [Fact]
    public async Task A_League_manager_has_the_managers_switch_and_the_Leagues_group_turns_its_news_off()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Leagues = true };
        var game = await GameAsync(factory);
        var ann = await MemberAsync(factory, game.Manager, game.ClubId, "Ann");

        Assert.Equal(new(On: true, Games: true, Socials: true, Leagues: true, Managing: null, ManagingPushed: false), await SwitchesAsync(ann));
        (await ann.Client.PutAsJsonAsync("/notifications/preference/groups/Leagues", new { on = false })).EnsureSuccessStatusCode();
        await MakeLeagueManagerAsync(game.Manager, game.ClubId, ann);
        Assert.Equal(new(On: true, Games: true, Socials: true, Leagues: false, Managing: true, ManagingPushed: false), await SwitchesAsync(ann));

        await AskForLeagueAsync(ann, game.LeagueId);
        await ToldAsync(channel, "Ann is asking to join Summer Ladder");
        await AnswerAsync(game.Manager, game.LeagueId, ann, "approval");
        await factory.DisposeAsync();

        Assert.DoesNotContain(channel.Deliveries, d => d.Message.Title == "Ann is in Summer Ladder");
    }
}
