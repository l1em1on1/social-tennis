using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// What happens to a week's replies when it, its Social or a member goes (#15, ADR-0024, ADR-0038): a cancelled week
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
        (await AddGuestAsync(manager, created.Id, Week(1), new { name = "Gus Guest" })).EnsureSuccessStatusCode();

        factory.Clock.Now = London(Today, 19, 30);
        (await manager.PostAsync($"/socials/{created.Id}/end", null)).EnsureSuccessStatusCode();

        Assert.Equal(["Ann"], await InNamesAsync(ann.Client, created.Id, Today));
        Assert.Equal(HttpStatusCode.NotFound, (await ann.Client.GetAsync($"/socials/{created.Id}/sessions/{Iso(Week(1))}")).StatusCode);
        // Gone, not just out of sight: the week's row and its names, the guest's too.
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialReplies.CountAsync(r => r.SocialId == created.Id && r.Date == Week(1))));
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialSessions.CountAsync(r => r.SocialId == created.Id && r.Date == Week(1))));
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
        (await AddGuestAsync(manager, created.Id, later.Date, new { name = "Later Guest", rating = 30 })).EnsureSuccessStatusCode();
        factory.Clock.Now = start;

        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));

        var old = Assert.Single(await InsAsync(manager, created.Id, created.FirstDate));
        Assert.Equal(("Guest", true, 1), (old.Name, old.Guest, old.Details!.Rating));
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
}
