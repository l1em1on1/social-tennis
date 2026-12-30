using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    private static Task<HttpResponseMessage> SetFollowAsync(Person person, Guid socialId, Guid playerId, bool? following) =>
        person.Client.PutAsJsonAsync($"/socials/{socialId}/followers/{playerId}", new { following });

    private static async Task FollowAsync(Person person, Guid socialId, bool following = true) =>
        Assert.Equal(HttpStatusCode.NoContent, (await SetFollowAsync(person, socialId, person.PlayerId, following)).StatusCode);

    private static async Task<IReadOnlyList<YourSocialFollow>> FollowsAsync(HttpClient client, Guid socialId) =>
        (await client.GetFromJsonAsync<GetSocialResponse>($"/socials/{socialId}"))!.YourFollows;

    private static async Task<bool> FollowsAsync(Person person, Guid socialId) =>
        (await FollowsAsync(person.Client, socialId)).Single(f => f.PlayerId == person.PlayerId).Following;

    [Theory]
    [InlineData("In")]
    [InlineData("Maybe")]
    public async Task Saying_theyre_coming_follows_a_Social_until_they_unfollow_and_then_only_they_can_again(string coming)
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");

        await RepliedAsync(ann, created.Id, Today, "Out");
        Assert.False(await FollowsAsync(ann, created.Id));
        await RepliedAsync(ann, created.Id, Today, coming);
        Assert.True(await FollowsAsync(ann, created.Id));
        await RepliedAsync(ann, created.Id, Today, "Out");
        Assert.True(await FollowsAsync(ann, created.Id));

        await FollowAsync(ann, created.Id, false);
        await RepliedAsync(ann, created.Id, Today, coming);
        Assert.False(await FollowsAsync(ann, created.Id));
        await FollowAsync(ann, created.Id);
        Assert.True(await FollowsAsync(ann, created.Id));
    }

    [Fact]
    public async Task Only_a_member_follows_and_only_as_a_Player_of_their_own()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var hidden = await CreatedAsync(manager, clubId, InvitationOnly());
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        var (elsewhere, other) = await ClubAsync();
        var eve = await MemberAsync(other, elsewhere, "Eve");

        Assert.Equal(HttpStatusCode.BadRequest, (await SetFollowAsync(ann, created.Id, ann.PlayerId, null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await SetFollowAsync(ann, created.Id, bob.PlayerId, true)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await SetFollowAsync(ann, hidden.Id, ann.PlayerId, true)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SetFollowAsync(eve, created.Id, eve.PlayerId, true)).StatusCode);
        Assert.False(await FollowsAsync(bob, created.Id));
        // With no Player in the Club, there's nobody to follow it for.
        Assert.Empty(await FollowsAsync(manager, created.Id));
    }

    [Fact]
    public async Task Followers_who_havent_answered_are_waited_for_while_the_Social_is_for_them()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        await MemberAsync(manager, clubId, "Cat");
        await FollowAsync(ann, created.Id);
        await FollowAsync(bob, created.Id);

        Assert.Equal(["Ann", "Bob"], (await OthersAsync(manager, created.Id, Today)).NoReply);
        await RepliedAsync(bob, created.Id, Today, "In");
        Assert.Equal(["Ann"], (await OthersAsync(manager, created.Id, Today)).NoReply);

        // Kept out by its levels, she can't reply, but can still unfollow.
        (await UpdateAsync(manager, created.Id, With(Settings(), ("minLevel", 1), ("maxLevel", 2)))).EnsureSuccessStatusCode();
        Assert.Empty((await OthersAsync(manager, created.Id, Today)).NoReply);
        Assert.True(await FollowsAsync(ann, created.Id));
        await FollowAsync(ann, created.Id, false);
        Assert.Empty(await FollowsAsync(ann.Client, created.Id));
    }

    [Fact]
    public async Task An_invitation_follows_and_someone_invited_who_unfollows_is_still_waited_for()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, InvitationOnly());
        var ann = await MemberAsync(manager, clubId, "Ann");
        await InvitedAsync(manager, created.Id, ann.PlayerId);
        Assert.True(await FollowsAsync(ann, created.Id));

        await FollowAsync(ann, created.Id, false);
        Assert.Equal(["Ann"], (await OthersAsync(manager, created.Id, Today)).NoReply);

        // Invited again, it stays as they left it.
        await UninvitedAsync(manager, created.Id, ann.PlayerId);
        await InvitedAsync(manager, created.Id, ann.PlayerId);
        Assert.False(await FollowsAsync(ann, created.Id));
    }

    [Fact]
    public async Task Leaving_the_Club_ends_following()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        await FollowAsync(ann, created.Id);

        (await manager.DeleteAsync($"/clubs/{clubId}/members/{ann.PlayerId}")).EnsureSuccessStatusCode();
        Assert.Empty((await OthersAsync(manager, created.Id, Today)).NoReply);
        (await factory.AskToJoinAsync(ann.Client, clubId, ann.PlayerId)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/clubs/{clubId}/members/{ann.PlayerId}/approval", null)).EnsureSuccessStatusCode();

        Assert.False(await FollowsAsync(ann, created.Id));
    }
}
