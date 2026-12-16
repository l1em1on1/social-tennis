using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>The second kind: a member invited to a Social is told, and one taken off isn't.</summary>
public partial class NotificationsTests
{
    private sealed record InvitedTo(HttpClient Manager, Guid ClubId, string ClubName, Guid SocialId);

    /// <summary>A Club with a court, its manager, and an invitation-only Social there (unless not), Thursdays 19:00 to 21:00.</summary>
    private static async Task<InvitedTo> InvitationOnlySocialAsync(Factory factory, bool invitationOnly = true)
    {
        var admin = await factory.AdminClientAsync();
        var clubName = $"Invite Club {Guid.NewGuid():N}";
        var created = await admin.PostAsJsonAsync("/clubs", new { name = clubName });
        var clubId = (await created.Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        var manager = await factory.CreateManagerClientAsync(clubId);
        var court = await manager.PostAsJsonAsync($"/clubs/{clubId}/courts", new { number = 1, surface = "Astro", lights = false });
        var courtId = (await court.Content.ReadFromJsonAsync<AddClubCourtResponse>())!.Id;
        var social = await manager.PostAsJsonAsync($"/clubs/{clubId}/socials", new
        {
            name = "Secret Social",
            weekday = "Thursday",
            startTime = "19:00",
            endTime = "21:00",
            roundMinutes = 20,
            courtIds = new[] { courtId },
            format = "FullRedraw",
            singles = "None",
            invitationOnly,
        });
        Assert.Equal(HttpStatusCode.Created, social.StatusCode);
        var socialId = (await social.Content.ReadFromJsonAsync<CreateSocialResponse>())!.Id;
        return new InvitedTo(manager, clubId, clubName, socialId);
    }

    [Fact]
    public async Task Being_invited_to_a_Social_tells_the_User_holding_the_Player_once_and_being_taken_off_tells_nobody()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");
        var invite = $"/socials/{social.SocialId}/invitations/{ann.PlayerId}";

        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync(invite, null)).StatusCode);
        await channel.WaitForAsync(1);
        // Invited again, or taken off, nobody hears of it.
        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync(invite, null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.DeleteAsync(invite)).StatusCode);
        await factory.DisposeAsync();

        var (message, recipients) = Assert.Single(channel.Deliveries);
        Assert.Equal([ann.UserId], UsersOf(recipients));
        Assert.Equal("You're invited to Secret Social", message.Title);
        Assert.Equal(
            [$"Ann is invited to Secret Social at {social.ClubName}.", "Thursdays, 19:00–21:00", "Say you're in for the weeks you can play."],
            message.Lines);
        Assert.Equal(new NotificationLink("See the social", $"/socials/{social.SocialId}"), message.Link);
        Assert.Empty(message.Attachments);
    }

    [Fact]
    public async Task A_member_not_invited_whom_a_manager_adds_to_a_week_is_invited_told_once_and_sees_every_week()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var social = await InvitationOnlySocialAsync(factory);
        var bob = await MemberAsync(factory, social.Manager, social.ClubId, "Bob");
        var weeks = (await social.Manager.GetFromJsonAsync<GetSocialSessionsResponse>($"/socials/{social.SocialId}/sessions"))!.Sessions;
        var added = $"/socials/{social.SocialId}/sessions/{weeks[0].Date:yyyy-MM-dd}/list/players/{bob.PlayerId}";

        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync(added, null)).StatusCode);
        await channel.WaitForAsync(1);
        // Added again, they're invited already: nobody hears of it twice.
        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync(added, null)).StatusCode);

        var invitees = (await social.Manager.GetFromJsonAsync<GetSocialInvitationsResponse>($"/socials/{social.SocialId}/invitations"))!.Players;
        Assert.Equal([bob.PlayerId], invitees.Where(p => p.Invited).Select(p => p.PlayerId));
        var tab = (await bob.Client.GetFromJsonAsync<GetMemberSocialsResponse>("/socials"))!;
        Assert.Contains(social.SocialId, tab.Clubs.SelectMany(c => c.Socials).Select(s => s.Social.Id));
        Assert.Equal(HttpStatusCode.OK, (await bob.Client.GetAsync($"/socials/{social.SocialId}")).StatusCode);
        var theirs = (await bob.Client.GetFromJsonAsync<GetSocialSessionsResponse>($"/socials/{social.SocialId}/sessions"))!.Sessions;
        Assert.Equal(weeks.Select(w => w.Date), theirs.Select(w => w.Date));
        foreach (var week in weeks)
        {
            var path = $"/socials/{social.SocialId}/sessions/{week.Date:yyyy-MM-dd}";
            Assert.Equal((path, HttpStatusCode.OK), (path, (await bob.Client.GetAsync(path)).StatusCode));
        }

        await factory.DisposeAsync();
        var (message, recipients) = Assert.Single(channel.Deliveries);
        Assert.Equal([bob.UserId], UsersOf(recipients));
        Assert.Equal("You're invited to Secret Social", message.Title);
    }

    [Fact]
    public async Task A_member_whom_a_manager_adds_to_a_week_of_an_open_Social_is_not_invited_and_not_told()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var social = await InvitationOnlySocialAsync(factory, invitationOnly: false);
        var bob = await MemberAsync(factory, social.Manager, social.ClubId, "Bob");
        var weeks = (await social.Manager.GetFromJsonAsync<GetSocialSessionsResponse>($"/socials/{social.SocialId}/sessions"))!.Sessions;

        var added = $"/socials/{social.SocialId}/sessions/{weeks[0].Date:yyyy-MM-dd}/list/players/{bob.PlayerId}";
        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync(added, null)).StatusCode);

        // The list kept for when it's invitation only stays as it was: nobody on it.
        var invitees = (await social.Manager.GetFromJsonAsync<GetSocialInvitationsResponse>($"/socials/{social.SocialId}/invitations"))!.Players;
        Assert.DoesNotContain(invitees, p => p.Invited);
        await factory.DisposeAsync();
        Assert.Empty(channel.Deliveries);
    }

    [Fact]
    public async Task An_invitation_taken_back_before_it_is_sent_says_nothing()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");
        (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}", null)).EnsureSuccessStatusCode();
        (await social.Manager.DeleteAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}")).EnsureSuccessStatusCode();

        // Composed as it's sent: the invitation has gone by then.
        using var scope = factory.Services.CreateScope();
        var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == typeof(SocialInvited));
        Assert.Null(await composer.ComposeAsync(new SocialInvited(social.SocialId, ann.PlayerId), CancellationToken.None));
    }
}
