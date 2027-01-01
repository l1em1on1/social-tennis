using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Every name is made up.</summary>
public partial class SocialsTests
{
    private static async Task<IReadOnlyList<UnclaimedPlayer>> UnclaimedAsync(HttpClient manager, Guid clubId) =>
        (await manager.GetFromJsonAsync<GetUnclaimedPlayersResponse>($"/clubs/{clubId}/unclaimed-players"))!.Players;

    private static Task<HttpResponseMessage> ClaimAsync(HttpClient manager, Guid clubId, Guid playerId, string email) =>
        manager.PostAsJsonAsync($"/clubs/{clubId}/unclaimed-players/{playerId}/claim", new { email });

    private static async Task<Guid> UnclaimedIdAsync(HttpClient manager, Guid clubId, string name) =>
        (await UnclaimedAsync(manager, clubId)).Single(p => p.Name == name).PlayerId;

    [Fact]
    public async Task Saving_past_results_makes_an_unclaimed_Player_for_each_new_name_which_the_run_rates_from_its_Level()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Mo Sloe", level: 4);
        // Today: Mo, at 1,700, loses to Nell, given Level 4 here, so at 1,700 too. Pip beats Rex, both with no Level, at
        // 1,500.
        var id = await PreviewAsync(clubId, SinglesOnly(
            [InWords(Today), "Mo Sloe", "Nell  Oak", 4, 6],
            [InWords(Today), "Pip Quill", "Rex Sage", 6, 0]));
        Assert.Equal(["Nell Oak", "Pip Quill", "Rex Sage"], (await PastResultsAsync(clubId)).Preview!.NewNames);

        Assert.Empty(await UnclaimedAsync(manager, clubId));
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, new([new("nell oak", 4)], []))).StatusCode);

        var unclaimed = await UnclaimedAsync(manager, clubId);
        Assert.Equal(
            [("Nell Oak", (int?)4, (int?)null), ("Pip Quill", null, null), ("Rex Sage", null, null)],
            unclaimed.Select(p => (p.Name, p.Level, p.SinglesRating)));

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        Assert.Equal(1_538, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId]);
        Assert.Equal(
            [("Nell Oak", (int?)1_862), ("Pip Quill", 1_662), ("Rex Sage", 1_338)],
            (await UnclaimedAsync(manager, clubId)).Select(p => (p.Name, p.SinglesRating)));

        // Only its managers see them: not among the members, and not for a member.
        Assert.DoesNotContain((await WorkedOutAsync(manager, clubId)).Keys, unclaimed.Select(p => p.PlayerId).Contains);
        Assert.Equal(HttpStatusCode.Forbidden, (await mo.Client.GetAsync($"/clubs/{clubId}/unclaimed-players")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await ClaimAsync(mo.Client, clubId, unclaimed[0].PlayerId, "mo@example.test")).StatusCode);
    }

    [Fact]
    public async Task An_unclaimed_Player_cant_be_put_in_a_League_or_a_Social_nor_removed_as_a_member()
    {
        var (clubId, manager) = await ClubAsync();
        await SavedAsync(clubId, SinglesOnly([InWords(Today), "Nell Oak", "Pip Quill", 6, 4]));
        var nell = await UnclaimedIdAsync(manager, clubId, "Nell Oak");

        var leagueId = await CreateLeagueAsync(manager, clubId);
        await AssertRefusedAsync(await manager.PutAsync($"/leagues/{leagueId}/participants/{nell}", null), "not-a-club-member");
        var social = await CreatedAsync(manager, clubId);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsync($"/socials/{social.Id}/invitations/{nell}", null)).StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await manager.PutAsync($"/socials/{social.Id}/sessions/{Iso(social.FirstDate)}/list/players/{nell}", null)).StatusCode);

        // It goes only with the past results.
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/members/{nell}")).StatusCode);
        Assert.Contains(await UnclaimedAsync(manager, clubId), p => p.PlayerId == nell);
    }

    [Fact]
    public async Task A_manager_gives_an_unclaimed_Player_to_someone_by_email_who_holds_it_with_its_Level_and_results()
    {
        var (clubId, manager) = await ClubAsync();
        // Nell, at Level 2's 1,300, beats Pip, at 1,500.
        await SavedAsync(clubId, SinglesOnly([InWords(Today), "Nell Oak", "Pip Quill", 6, 0]), new([new("Nell Oak", 2)], []));
        var nell = await UnclaimedIdAsync(manager, clubId, "Nell Oak");
        var email = $"nell-{Guid.NewGuid():N}@example.test";

        Assert.Equal(HttpStatusCode.NoContent, (await ClaimAsync(manager, clubId, nell, email)).StatusCode);

        // A member now, held by that address, and no longer unclaimed: given again, it isn't there to give.
        Assert.DoesNotContain(await UnclaimedAsync(manager, clubId), p => p.PlayerId == nell);
        Assert.Equal(HttpStatusCode.NotFound, (await ClaimAsync(manager, clubId, nell, email)).StatusCode);
        var member = (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members"))!.Members.Single(m => m.PlayerId == nell);
        Assert.Equal((email, (int?)2), (member.Email, member.Level));
        var held = (await (await factory.CreateSignedInClientAsync(email)).GetFromJsonAsync<GetPlayersResponse>("/players"))!.Players.Single();
        Assert.Equal((nell, "Nell Oak", clubId, true, (int?)2), (held.Id, held.Name, held.Clubs.Single().Id, held.Clubs.Single().Approved, held.Clubs.Single().Level));

        // Their past results stay theirs.
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal(1_532, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[nell]);

        // An address that already has a player of that name isn't given a second.
        var pip = await UnclaimedIdAsync(manager, clubId, "Pip Quill");
        var pipsEmail = $"pip-{Guid.NewGuid():N}@example.test";
        await NewPlayerAsync(await factory.CreateSignedInClientAsync(pipsEmail), "pip quill");
        await AssertRefusedAsync(await ClaimAsync(manager, clubId, pip, pipsEmail), "name-already-held");
        Assert.Contains(await UnclaimedAsync(manager, clubId), p => p.PlayerId == pip);
    }

    [Fact]
    public async Task Replacing_past_results_keeps_the_unclaimed_Players_still_named_and_removing_them_removes_the_rest()
    {
        var (clubId, manager) = await ClubAsync();
        await SavedAsync(
            clubId,
            SinglesOnly([InWords(Today), "Nell Oak", "Pip Quill", 6, 4], [InWords(Today), "Rex Sage", "Pip Quill", 6, 4]),
            new([new("Nell Oak", 2)], []));
        var nell = await UnclaimedIdAsync(manager, clubId, "Nell Oak");
        var rex = await UnclaimedIdAsync(manager, clubId, "Rex Sage");
        (await ClaimAsync(manager, clubId, rex, $"rex-{Guid.NewGuid():N}@example.test")).EnsureSuccessStatusCode();

        // The new file names Nell, as one of the Club's Players already, and Tam, who's new. A Level for Nell is let be.
        var second = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "nell oak", "Tam Teak", 6, 4]));
        var preview = (await PastResultsAsync(clubId)).Preview!;
        Assert.Equal((2, 1), (preview.Names, preview.Matched));
        Assert.Equal(["Tam Teak"], preview.NewNames);
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, second, new([new("Nell Oak", 5), new("Tam Teak", 4)], []))).StatusCode);

        // Nell kept, with her Level; Pip gone; Tam made; Rex, claimed, still a member.
        Assert.Equal(
            [("Nell Oak", (int?)2, true), ("Tam Teak", 4, false)],
            (await UnclaimedAsync(manager, clubId)).Select(p => (p.Name, p.Level, p.PlayerId == nell)));
        Assert.Contains(rex, (await WorkedOutAsync(manager, clubId)).Keys);

        Assert.Equal(HttpStatusCode.NoContent, (await (await factory.AdminClientAsync()).DeleteAsync($"/clubs/{clubId}/past-results/{second}")).StatusCode);
        Assert.Empty(await UnclaimedAsync(manager, clubId));
        Assert.Contains(rex, (await WorkedOutAsync(manager, clubId)).Keys);
    }
}
