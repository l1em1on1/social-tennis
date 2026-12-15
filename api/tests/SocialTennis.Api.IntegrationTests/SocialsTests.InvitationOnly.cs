using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// An invitation-only Social (CONTEXT.md, Social): its managers invite members of its Club, one list for the series;
/// only those invited, and those who run it, see it, and the invited reply whatever its limits. Turning it on, or
/// taking someone off, takes the replies of those not invited off the weeks not started.
/// </summary>
public partial class SocialsTests
{
    private static Task<HttpResponseMessage> InviteAsync(HttpClient client, Guid socialId, Guid playerId) =>
        client.PutAsync($"/socials/{socialId}/invitations/{playerId}", null);

    private static async Task InvitedAsync(HttpClient client, Guid socialId, Guid playerId) =>
        Assert.Equal(HttpStatusCode.NoContent, (await InviteAsync(client, socialId, playerId)).StatusCode);

    private static async Task UninvitedAsync(HttpClient client, Guid socialId, Guid playerId) =>
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/socials/{socialId}/invitations/{playerId}")).StatusCode);

    private static async Task<IReadOnlyList<SocialInvitee>> InviteesAsync(HttpClient client, Guid socialId) =>
        (await client.GetFromJsonAsync<GetSocialInvitationsResponse>($"/socials/{socialId}/invitations"))!.Players;

    private static Dictionary<string, object?> InvitationOnly(Dictionary<string, object?>? settings = null) =>
        With(settings ?? Settings(), ("invitationOnly", true));

    /// <summary>The Socials the Club's list gives the caller are these, and so are the Club's on the Socials tab, each read on its own.</summary>
    private static async Task AssertListedAsync(HttpClient client, Guid clubId, params Guid[] socialIds)
    {
        var club = (await client.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!;
        var tab = (await client.GetFromJsonAsync<GetMemberSocialsResponse>("/socials"))!;
        Assert.Equal(socialIds.Order(), club.Socials.Select(s => s.Id).Order());
        Assert.Equal(socialIds.Order(), tab.Clubs.Where(c => c.Id == clubId).SelectMany(c => c.Socials).Select(s => s.Social.Id).Order());
    }

    [Fact]
    public async Task An_invitation_only_Social_is_hidden_from_a_member_not_invited_in_every_read()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Invited");
        var bob = await MemberAsync(manager, clubId, "Bob Uninvited");
        var open = await CreatedAsync(manager, clubId, Settings("Open Social"));
        var created = await CreatedAsync(manager, clubId, InvitationOnly(Settings("Secret Social")));
        await InvitedAsync(manager, created.Id, ann.PlayerId);

        Assert.True((await SocialAsync(manager, created.Id)).InvitationOnly);
        await AssertListedAsync(bob.Client, clubId, open.Id);
        foreach (var path in new[]
        {
            $"/socials/{created.Id}",
            $"/socials/{created.Id}/sessions",
            $"/socials/{created.Id}/sessions?past=true",
            $"/socials/{created.Id}/sessions/{Iso(Today)}",
        })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await bob.Client.GetAsync(path)).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await ann.Client.GetAsync(path)).StatusCode);
        }

        // Asked for by id, it answers as a Social that isn't there, through the API's reply too.
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(bob, created.Id, Today, "In")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(bob, created.Id, Today, "Out")).StatusCode);
        await AssertListedAsync(ann.Client, clubId, open.Id, created.Id);
    }

    [Fact]
    public async Task A_member_not_invited_whom_a_manager_adds_to_a_week_sees_that_week_alone_and_says_Out_to_it()
    {
        var (clubId, manager) = await ClubAsync();
        var bob = await MemberAsync(manager, clubId, "Bob Added");
        var created = await CreatedAsync(manager, clubId, InvitationOnly());
        var next = Week(1);
        (await OpenAsync(manager, created.Id, next)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await AddPlayerAsync(manager, created.Id, Today, bob.PlayerId)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await bob.Client.GetAsync($"/socials/{created.Id}/sessions/{Iso(Today)}")).StatusCode);
        await RepliedAsync(bob, created.Id, Today, "Out");
        // Still on the week, they see it; In again is the invitation's to allow.
        Assert.Equal(HttpStatusCode.OK, (await bob.Client.GetAsync($"/socials/{created.Id}/sessions/{Iso(Today)}")).StatusCode);
        await AssertRefusedAsync(await ReplyAsync(bob, created.Id, Today, "In"), "not-invited");

        // Nothing else of the Social is theirs to see, nor another week to reply to.
        await AssertListedAsync(bob.Client, clubId);
        foreach (var path in new[]
        {
            $"/socials/{created.Id}",
            $"/socials/{created.Id}/sessions",
            $"/socials/{created.Id}/sessions/{Iso(next)}",
        })
        {
            Assert.Equal((path, HttpStatusCode.NotFound), (path, (await bob.Client.GetAsync(path)).StatusCode));
        }

        foreach (var answer in new[] { "Out", "Maybe", "In" })
        {
            Assert.Equal((answer, HttpStatusCode.NotFound), (answer, (await ReplyAsync(bob, created.Id, next, answer)).StatusCode));
        }
    }

    [Fact]
    public async Task Those_who_run_an_invitation_only_Social_see_it_invited_or_not()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Runs");
        var other = await SocialManagerAsync(manager, clubId, "Olly Other");
        var created = await CreatedAsync(sam.Client, clubId, InvitationOnly());

        await AssertListedAsync(sam.Client, clubId, created.Id);
        Assert.Equal(HttpStatusCode.OK, (await sam.Client.GetAsync($"/socials/{created.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await manager.GetAsync($"/socials/{created.Id}")).StatusCode);
        Assert.Contains(created.Id, (await manager.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!.Socials.Select(s => s.Id));
        // A Social manager of the Club who doesn't run it is anyone else to it.
        await AssertListedAsync(other.Client, clubId);
        Assert.Equal(HttpStatusCode.NotFound, (await other.Client.GetAsync($"/socials/{created.Id}")).StatusCode);

        // Running it isn't an invitation: their own Player isn't on it, so doesn't reply.
        await AssertRefusedAsync(await ReplyAsync(sam, created.Id, Today, "In"), "not-invited");
        Assert.Equal(SocialLimit.NotInvited, (await YourAsync(sam, created.Id, Today)).KeptOutBy);
    }

    [Fact]
    public async Task An_invited_member_replies_whatever_the_limits_and_their_other_Player_not_invited_cannot()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Invited", PlayerGender.Male, level: 1);
        var made = await ann.Client.PostAsJsonAsync("/players", new { name = "Kit Child" });
        var kitId = (await made.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(ann.Client, clubId, kitId)).EnsureSuccessStatusCode();
        var limited = With(Settings(), ("minLevel", 4), ("maxLevel", 5), ("gender", "Female"));
        var created = await CreatedAsync(manager, clubId, InvitationOnly(limited));
        await InvitedAsync(manager, created.Id, ann.PlayerId);

        Assert.Null((await YourAsync(ann, created.Id, Today)).KeptOutBy);
        foreach (var answer in new[] { "Maybe", "In", "Out" })
        {
            await RepliedAsync(ann, created.Id, Today, answer);
        }

        var kit = new Person(ann.Client, ann.UserId, kitId);
        Assert.Equal(SocialLimit.NotInvited, (await YourAsync(kit, created.Id, Today)).KeptOutBy);
        await AssertRefusedAsync(await ReplyAsync(kit, created.Id, Today, "In"), "not-invited");
        await AssertRefusedAsync(await ReplyAsync(kit, created.Id, Today, "Maybe"), "not-invited");

        // Turned off, its limits are back, and the invitation, kept, counts for nothing.
        (await UpdateAsync(manager, created.Id, limited)).EnsureSuccessStatusCode();
        Assert.Equal(SocialLimit.Levels, (await YourAsync(ann, created.Id, Today)).KeptOutBy);
        await AssertRefusedAsync(await ReplyAsync(ann, created.Id, Today, "In"), "outside-levels");
    }

    [Fact]
    public async Task Turning_it_on_takes_off_the_replies_of_those_not_invited_from_weeks_not_started()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Invited");
        var bob = await MemberAsync(manager, clubId, "Bob Uninvited");
        var created = await CreatedAsync(manager, clubId);
        var next = Today.AddDays(7);
        (await OpenAsync(manager, created.Id, next)).EnsureSuccessStatusCode();
        foreach (var date in new[] { Today, next })
        {
            await RepliedAsync(ann, created.Id, date, "In");
            await RepliedAsync(bob, created.Id, date, "Maybe");
        }

        Assert.Equal(HttpStatusCode.Created, (await AddGuestAsync(manager, created.Id, next, new { name = "Lou Guest" })).StatusCode);
        await InvitedAsync(manager, created.Id, ann.PlayerId);
        factory.Clock.Now = London(Today, 19, 30);

        (await UpdateAsync(manager, created.Id, InvitationOnly())).EnsureSuccessStatusCode();

        // Today's week has started, so keeps what it had; next week's loses Bob, and keeps its guest.
        var played = await ListAsync(manager, created.Id, Today);
        Assert.Equal(["Bob Uninvited"], played.Maybes.Select(e => e.Name));
        var toCome = await ListAsync(manager, created.Id, next);
        Assert.Equal(["Ann Invited", "Lou Guest"], toCome.Waiting.Select(e => e.Name));
        Assert.Empty(toCome.Maybes);
    }

    [Fact]
    public async Task Taking_someone_off_the_invitations_takes_off_their_replies_and_hides_it_from_them()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Invited");
        var cat = await MemberAsync(manager, clubId, "Cat Invited");
        var created = await CreatedAsync(manager, clubId, InvitationOnly());
        await InvitedAsync(manager, created.Id, ann.PlayerId);
        await InvitedAsync(manager, created.Id, cat.PlayerId);
        await RepliedAsync(ann, created.Id, Today, "In");
        await RepliedAsync(cat, created.Id, Today, "In");

        await UninvitedAsync(manager, created.Id, ann.PlayerId);

        Assert.Equal(["Cat Invited"], (await ListAsync(manager, created.Id, Today)).Waiting.Select(e => e.Name));
        Assert.Equal(HttpStatusCode.NotFound, (await ann.Client.GetAsync($"/socials/{created.Id}")).StatusCode);
        await AssertListedAsync(ann.Client, clubId);
        // One not invited changes nothing.
        await UninvitedAsync(manager, created.Id, ann.PlayerId);
    }

    [Fact]
    public async Task Taking_someone_off_an_open_Social_s_invitations_keeps_their_replies()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Invited");
        var created = await CreatedAsync(manager, clubId);
        await InvitedAsync(manager, created.Id, ann.PlayerId);
        await RepliedAsync(ann, created.Id, Today, "In");

        await UninvitedAsync(manager, created.Id, ann.PlayerId);

        Assert.Equal(["Ann Invited"], (await ListAsync(manager, created.Id, Today)).Waiting.Select(e => e.Name));
    }

    [Fact]
    public async Task Turned_off_it_keeps_its_invitations_for_when_it_is_turned_on_again()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Invited");
        var bob = await MemberAsync(manager, clubId, "Bob Uninvited");
        var created = await CreatedAsync(manager, clubId, InvitationOnly());
        await InvitedAsync(manager, created.Id, ann.PlayerId);

        (await UpdateAsync(manager, created.Id, Settings())).EnsureSuccessStatusCode();
        Assert.False((await SocialAsync(manager, created.Id)).InvitationOnly);
        await AssertListedAsync(bob.Client, clubId, created.Id);
        Assert.Equal(["Ann Invited"], (await InviteesAsync(manager, created.Id)).Where(p => p.Invited).Select(p => p.Name));

        (await UpdateAsync(manager, created.Id, InvitationOnly())).EnsureSuccessStatusCode();
        await AssertListedAsync(bob.Client, clubId);
        await AssertListedAsync(ann.Client, clubId, created.Id);
    }

    [Fact]
    public async Task Its_managers_invite_from_the_Club_s_members_by_name()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Runs");
        var ann = await MemberAsync(manager, clubId, "Ann Member");
        var (elsewhere, elsewhereManager) = await ClubAsync();
        var stranger = await MemberAsync(elsewhereManager, elsewhere, "Sue Stranger");
        var created = await CreatedAsync(sam.Client, clubId, InvitationOnly());

        await InvitedAsync(sam.Client, created.Id, ann.PlayerId);
        // Invited again, nothing changes.
        await InvitedAsync(sam.Client, created.Id, ann.PlayerId);

        var bySam = await InviteesAsync(sam.Client, created.Id);
        Assert.Equal(
            [("Ann Member", (string?)null, true), ("Sam Runs", null, false)],
            bySam.Select(p => (p.Name, p.Email, p.Invited)));
        Assert.DoesNotContain(stranger.PlayerId, bySam.Select(p => p.PlayerId));
        Assert.All(await InviteesAsync(manager, created.Id), p => Assert.NotNull(p.Email));
        // Only a member of its Club, and only of a Social there is.
        Assert.Equal(HttpStatusCode.NotFound, (await InviteAsync(sam.Client, created.Id, stranger.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await InviteAsync(manager, Guid.NewGuid(), ann.PlayerId)).StatusCode);
    }

    [Fact]
    public async Task An_invited_Player_who_leaves_the_Club_lets_their_holder_see_it_no_longer()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Leaves");
        var made = await ann.Client.PostAsJsonAsync("/players", new { name = "Kit Stays" });
        var kitId = (await made.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(ann.Client, clubId, kitId)).EnsureSuccessStatusCode();
        var created = await CreatedAsync(manager, clubId, InvitationOnly());
        await InvitedAsync(manager, created.Id, ann.PlayerId);
        Assert.Equal(HttpStatusCode.OK, (await ann.Client.GetAsync($"/socials/{created.Id}")).StatusCode);

        (await ann.Client.DeleteAsync($"/players/{ann.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        // Their other Player keeps them in the Club, but isn't invited.
        Assert.DoesNotContain(ann.PlayerId, (await InviteesAsync(manager, created.Id)).Select(p => p.PlayerId));
        Assert.Equal(HttpStatusCode.NotFound, (await ann.Client.GetAsync($"/socials/{created.Id}")).StatusCode);
        await AssertListedAsync(ann.Client, clubId);
    }

    [Fact]
    public async Task A_court_clash_with_an_invitation_only_Social_is_told_without_its_name_to_one_who_does_not_see_it()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        // Sam's, 19:00 to 21:00 on courts 1, 2 and 3; at the same time the Club manager's open one has court 3, and an
        // invitation-only one Sam doesn't run has court 5.
        var night = await CreatedAsync(sam.Client, clubId, With(Settings("Club Night"), ("courtIds", await CourtIdsAsync(manager, clubId, 3, 5))));
        await CreatedAsync(manager, clubId, With(Settings("Mixed Doubles"), ("courtIds", await CourtIdsAsync(manager, clubId, 3))));
        var secret = await CreatedAsync(manager, clubId, InvitationOnly(With(Settings("Secret Social"), ("courtIds", await CourtIdsAsync(manager, clubId, 5)))));

        // Sam hears of both courts, the invitation-only one unnamed, for the Social and for its weeks.
        string[] unnamed = ["3: Mixed Doubles", "5: another social"];
        Assert.Equal(unnamed, await ClashesAsync(manager, clubId, (await SocialAsync(sam.Client, night.Id)).CourtClashes));
        Assert.Equal(unnamed, await ClashesAsync(manager, clubId, (await SessionAsync(sam.Client, night.Id, Week(1))).CourtClashes));

        // The Club manager sees it, so hears its name; so does Sam once invited.
        string[] named = ["3: Mixed Doubles", "5: Secret Social"];
        Assert.Equal(named, await ClashesAsync(manager, clubId, (await SocialAsync(manager, night.Id)).CourtClashes));
        await InvitedAsync(manager, secret.Id, sam.PlayerId);
        Assert.Equal(named, await ClashesAsync(manager, clubId, (await SocialAsync(sam.Client, night.Id)).CourtClashes));
        Assert.Equal(named, await ClashesAsync(manager, clubId, (await SessionAsync(sam.Client, night.Id, Week(1))).CourtClashes));
    }
}
