using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Accounts;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// What happens to a week's replies when it, its Social or a member goes (ADR-0024): a cancelled week
/// keeps them; the weeks an ended Social drops go with theirs; a guest's name is forgotten 24 months after their week;
/// and a deleted member's replies go from the weeks to come and stay as "Former player" on those started.
/// </summary>
public partial class SocialsTests
{
    private async Task<T> InDatabaseAsync<T>(Func<TennisDbContext, Task<T>> read)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await read(scope.ServiceProvider.GetRequiredService<TennisDbContext>());
    }

    [Fact]
    public async Task A_cancelled_week_shows_as_cancelled_with_its_replies_kept()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        await RepliedAsync(ann, created.Id, Today, "In");
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Gus Guest" })).EnsureSuccessStatusCode();

        (await CancelAsync(manager, created.Id, Today)).EnsureSuccessStatusCode();
        var session = await SessionAsync(ann.Client, created.Id, Today);
        Assert.Equal(SocialSessionStatus.Cancelled, session.Status);
        Assert.Equal(["Ann", "Gus Guest"], session.List.Playing.Concat(session.List.Waiting).Select(e => e.Name));
        Assert.Equal(SocialAnswer.In, session.YourPlayers.Single().Answer);

        // Back on, as it was.
        (await UncancelAsync(manager, created.Id, Today)).EnsureSuccessStatusCode();
        Assert.Equal(["Ann", "Gus Guest"], await InNamesAsync(ann.Client, created.Id, Today));
    }

    [Fact]
    public async Task Ending_a_Social_drops_the_weeks_to_come_with_their_replies_and_keeps_the_one_started()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        (await OpenAsync(manager, created.Id, Week(1))).EnsureSuccessStatusCode();
        await RepliedAsync(ann, created.Id, Today, "In");
        await RepliedAsync(ann, created.Id, Week(1), "In");
        foreach (var guest in new[] { "Gus Guest", "Gil Guest", "Gem Guest" })
        {
            (await AddGuestAsync(manager, created.Id, Week(1), new { name = guest })).EnsureSuccessStatusCode();
        }

        await MadeDrawAsync(manager, created.Id, Week(1));

        factory.Clock.Now = London(Today, 19, 30);
        (await manager.PostAsync($"/socials/{created.Id}/end", null)).EnsureSuccessStatusCode();

        Assert.Equal(["Ann"], await InNamesAsync(ann.Client, created.Id, Today));
        Assert.Equal(HttpStatusCode.NotFound, (await ann.Client.GetAsync($"/socials/{created.Id}/sessions/{Iso(Week(1))}")).StatusCode);
        // Gone, not just out of sight: the week's row and its names, the guests' too, and its draw.
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialReplies.CountAsync(r => r.SocialId == created.Id && r.Date == Week(1))));
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialSessions.CountAsync(r => r.SocialId == created.Id && r.Date == Week(1))));
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialDraws.CountAsync(r => r.SocialId == created.Id && r.Date == Week(1))));
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialGames.CountAsync(r => r.SocialId == created.Id && r.Date == Week(1))));
    }

    [Fact]
    public async Task A_guests_name_is_kept_with_their_week_for_24_months_then_shown_as_Guest()
    {
        var (clubId, manager) = await ClubAsync();
        // A Social that ran two years ago and more: a guest on its first week, 25 months back, and one 23 months back.
        // Everyone signed in at the clock's start, so the job, which also deletes accounts unused for 24 months, keeps them.
        factory.Clock.Now = start.AddMonths(-SocialReply.GuestNameMonths - 1);
        var created = await CreatedAsync(manager, clubId);
        (await AddGuestAsync(manager, created.Id, created.FirstDate, new { name = "Old Guest" })).EnsureSuccessStatusCode();
        factory.Clock.Now = start.AddMonths(-SocialReply.GuestNameMonths + 1);
        var later = (await SocialAsync(manager, created.Id)).NextSession!;
        Assert.Equal(SocialSessionStatus.Open, later.Status);
        (await AddGuestAsync(manager, created.Id, later.Date, new { name = "Later Guest", level = 2 })).EnsureSuccessStatusCode();
        factory.Clock.Now = start;

        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));

        var old = Assert.Single(await InsAsync(manager, created.Id, created.FirstDate));
        Assert.Equal(("Guest", true, 1_000), (old.Name, old.Guest, old.Details!.Rating));
        Assert.Equal(["Later Guest"], await InNamesAsync(manager, created.Id, later.Date));
        // Forgotten, not just hidden.
        Assert.Equal(
            [null, "Later Guest"],
            await InDatabaseAsync(db => db.SocialReplies.Where(r => r.SocialId == created.Id).OrderBy(r => r.Date).Select(r => r.GuestName).ToListAsync()));
    }

    [Fact]
    public async Task Deleting_an_account_takes_its_replies_to_weeks_to_come_and_keeps_the_week_started_as_Former_player()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        (await OpenAsync(manager, created.Id, Week(1))).EnsureSuccessStatusCode();
        foreach (var date in new[] { Today, Week(1) })
        {
            await RepliedAsync(ann, created.Id, date, "In");
            await RepliedAsync(bob, created.Id, date, "In");
        }

        // Today's has started when Ann's account goes.
        factory.Clock.Now = London(Today, 19, 30);
        Assert.Equal(HttpStatusCode.NoContent, (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{ann.UserId}")).StatusCode);

        Assert.Equal(["Former player", "Bob"], await InNamesAsync(manager, created.Id, Today));
        Assert.Equal(["Bob"], await InNamesAsync(manager, created.Id, Week(1)));
    }

    [Fact]
    public async Task Deleting_an_account_goes_by_each_of_its_Socials_own_weeks()
    {
        var (clubId, manager) = await ClubAsync();
        var early = await CreatedAsync(manager, clubId);
        var late = await CreatedAsync(manager, clubId, With(Settings("Late Social"), ("startTime", "20:00"), ("endTime", "22:00")));
        var ann = await MemberAsync(manager, clubId, "Ann");
        await RepliedAsync(ann, early.Id, Today, "In");
        await RepliedAsync(ann, late.Id, Today, "In");

        // At 19:30 the early one's week has started, and the late one's hasn't.
        factory.Clock.Now = London(Today, 19, 30);
        Assert.Equal(HttpStatusCode.NoContent, (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{ann.UserId}")).StatusCode);

        Assert.Equal(["Former player"], await InNamesAsync(manager, early.Id, Today));
        Assert.Empty(await InNamesAsync(manager, late.Id, Today));
    }

    [Fact]
    public async Task Deleting_an_account_takes_its_reply_to_a_week_saved_past_the_range()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        // Opened early and replied to when the weeks ran a year ahead, a week past the range.
        var saved = Week(Social.WeeksAhead + 1);
        await SavedAsync(
            new SocialSession { SocialId = created.Id, Date = saved, OpenedAt = start },
            new SocialReply
            {
                Id = Guid.NewGuid(),
                SocialId = created.Id,
                Date = saved,
                PlayerId = ann.PlayerId,
                Answer = SocialAnswer.In,
                Position = 1,
                RepliedAt = start,
            });

        Assert.Equal(HttpStatusCode.NoContent, (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{ann.UserId}")).StatusCode);

        // A week on, it's in range, with no Former player on its list.
        factory.Clock.Now = London(Week(1), 9, 0);
        Assert.Empty(await InNamesAsync(manager, created.Id, saved));
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialReplies.CountAsync(r => r.SocialId == created.Id && r.Date == saved)));
    }

    [Fact]
    public async Task Deleting_accounts_one_after_another_reads_each_Socials_weeks_as_they_are_then()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        await RepliedAsync(ann, created.Id, Today, "In");
        await RepliedAsync(bob, created.Id, Today, "In");
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var auth = scope.ServiceProvider.GetRequiredService<IOptions<AuthOptions>>().Value;

        // One context for each account in turn, as the retention job has. Between the two, today's week moves to 18:30, and starts.
        factory.Clock.Now = London(Today, 18, 0);
        Assert.Equal(
            AccountDeletion.Outcome.Deleted,
            await AccountDeletion.DeleteAsync(db, auth, scope.ServiceProvider.GetRequiredService<Notifier>(), ann.UserId, null, factory.Clock.Now, lastSignedInBefore: null, CancellationToken.None));
        (await EditWeekAsync(manager, created.Id, Today, With(WeekSettings(), ("startTime", "18:30")))).EnsureSuccessStatusCode();
        factory.Clock.Now = London(Today, 18, 45);
        Assert.Equal(
            AccountDeletion.Outcome.Deleted,
            await AccountDeletion.DeleteAsync(db, auth, scope.ServiceProvider.GetRequiredService<Notifier>(), bob.UserId, null, factory.Clock.Now, lastSignedInBefore: null, CancellationToken.None));

        // Ann's went, from a week still to come; Bob's stays, on one that had started.
        Assert.Equal(["Former player"], await InNamesAsync(manager, created.Id, Today));
    }

    [Fact]
    public async Task Deleting_an_account_after_the_draw_leaves_its_place_empty_and_keeps_it_as_Former_player_once_started()
    {
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKLMN");
        await MadeDrawAsync(manager, socialId, Today);
        var admin = await factory.AdminClientAsync();

        // C's account goes before the week: C's place is empty in every round, though M and N wait.
        (await admin.DeleteAsync($"/users/{people['C'].UserId}")).EnsureSuccessStatusCode();
        Assert.Equal([.. FullRedrawOfTwelve.Select(r => r.Replace('C', '.'))], await RoundsAsync(manager, socialId, Today));

        // D's goes once it has started: D played, so the place stays, as Former player.
        factory.Clock.Now = London(Today, 19, 30);
        (await admin.DeleteAsync($"/users/{people['D'].UserId}")).EnsureSuccessStatusCode();
        var d = (await DrawAsync(manager, socialId, Today)).Rounds[0].Games[0].Side1[1];
        Assert.Equal((4, "Former player", false), (d.Place, d.Name, d.Empty));
    }

    [Fact]
    public async Task Deleting_accounts_one_after_another_leaves_each_place_empty()
    {
        var (_, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKLMN");
        await MadeDrawAsync(manager, socialId, Today);
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var auth = scope.ServiceProvider.GetRequiredService<IOptions<AuthOptions>>().Value;

        // One context for both, as the retention job has.
        foreach (var gone in "CD")
        {
            Assert.Equal(
                AccountDeletion.Outcome.Deleted,
                await AccountDeletion.DeleteAsync(db, auth, scope.ServiceProvider.GetRequiredService<Notifier>(), people[gone].UserId, null, factory.Clock.Now, lastSignedInBefore: null, CancellationToken.None));
        }

        Assert.Equal([.. FullRedrawOfTwelve.Select(r => r.Replace('C', '.').Replace('D', '.'))], await RoundsAsync(manager, socialId, Today));
    }

    [Fact]
    public async Task A_Former_player_on_a_one_gender_Social_isnt_marked_as_gender_unset()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings("Ladies' Night"), ("gender", "Female")));
        var wyn = await MemberAsync(manager, clubId, "Wyn", PlayerGender.Female);
        await RepliedAsync(wyn, created.Id, Today, "In");

        factory.Clock.Now = London(Today, 19, 30);
        (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{wyn.UserId}")).EnsureSuccessStatusCode();

        // Deleting the account cleared her gender; she had one when she replied.
        var entry = Assert.Single(await InsAsync(manager, created.Id, Today));
        Assert.Equal(("Former player", false), (entry.Name, entry.Details!.GenderUnset));
    }
}
