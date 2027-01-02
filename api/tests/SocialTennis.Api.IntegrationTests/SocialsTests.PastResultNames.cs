using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Every name is made up.</summary>
public partial class SocialsTests
{
    private static Task<HttpResponseMessage> LinkAsync(HttpClient manager, Guid clubId, Guid playerId, Guid memberId) =>
        manager.PostAsJsonAsync($"/clubs/{clubId}/unclaimed-players/{playerId}/link", new { memberId });

    [Fact]
    public async Task A_new_name_given_to_a_member_counts_for_them_and_is_remembered_for_the_next_file()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe", level: 2);
        var id = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]));

        var asked = await PastResultsAsync(clubId);
        Assert.Equal(["Mo Sloe", "Pip Quill"], asked.Preview!.NewNames);
        Assert.Contains(asked.Players, p => p.PlayerId == mo.PlayerId && p.Email is not null);
        Assert.Empty(asked.EarlierPicks);

        // The Level said beside it isn't taken: Maurice has his own.
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, new([new("Mo Sloe", 5)], [new("mo sloe", mo.PlayerId)]))).StatusCode);
        Assert.Equal(["Pip Quill"], (await UnclaimedAsync(manager, clubId)).Select(p => p.Name));
        Assert.Empty((await PastResultsAsync(clubId)).Players);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.True((await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId] > 1_300);

        await PreviewAsync(clubId, SinglesOnly([InWords(Today), "MO  SLOE", "Rex Sage", 6, 0]));
        var next = await PastResultsAsync(clubId);
        Assert.Equal(["MO SLOE", "Rex Sage"], next.Preview!.NewNames);
        var earlier = Assert.Single(next.EarlierPicks);
        Assert.Equal((true, mo.PlayerId), (earlier.Name.Equals("mo sloe", StringComparison.OrdinalIgnoreCase), earlier.PlayerId));
    }

    [Fact]
    public async Task A_name_given_to_a_member_is_asked_about_again_once_someone_else_has_it()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        await SavedAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]), new([], [new("Mo Sloe", mo.PlayerId)]));
        var social = await CreatedAsync(manager, clubId);
        var socialFile = await SocialPreviewAsync(clubId, social.Id, SinglesOnly([InWords(Today.AddDays(-1)), "Mo Sloe", "Pip Quill", 6, 1]));
        (await SaveAsync(clubId, socialFile, socialId: social.Id)).EnsureSuccessStatusCode();
        var unclaimed = await UnclaimedIdAsync(manager, clubId, "Mo Sloe");

        var id = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0], [InWords(Today), "Mo Sloe", "Rex Sage", 6, 0]));

        var asked = await PastResultsAsync(clubId);
        var shared = Assert.Single(asked.Preview!.SharedNames);
        Assert.Equal(new[] { mo.PlayerId, unclaimed }.Order(), shared.Players.Select(p => p.PlayerId).Order());
        Assert.Equal(mo.PlayerId, Assert.Single(asked.EarlierPicks, p => p.Name == "Mo Sloe").PlayerId);
        await AssertRefusedAsync(await SaveAsync(clubId, id, NoChoices), "shared-name-not-picked");

        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, new([], [new("Mo Sloe", mo.PlayerId)]))).StatusCode);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.True((await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId] > 1_300);
    }

    [Fact]
    public async Task A_new_names_pick_stands_when_someone_of_that_name_joins_before_the_save()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var id = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]));
        var joined = await MemberAsync(manager, clubId, "Mo Sloe");

        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, new([], [new("Mo Sloe", mo.PlayerId)]))).StatusCode);

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        var ratings = await WorkedOutAsync(manager, clubId, GameKind.Singles);
        Assert.True(ratings[mo.PlayerId] > ratings[joined.PlayerId]);
    }

    [Fact]
    public async Task A_new_name_cant_be_given_to_someone_outside_the_Club_nor_to_someone_already_in_the_game()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var (otherClubId, otherManager) = await ClubAsync();
        var outsider = await MemberAsync(otherManager, otherClubId, "Olive Ash");
        var id = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Maurice Sloe", 6, 0]));

        await AssertRefusedAsync(await SaveAsync(clubId, id, new([], [new("Mo Sloe", outsider.PlayerId)])), "not-a-club-member");
        await AssertRefusedAsync(await SaveAsync(clubId, id, new([], [new("Mo Sloe", mo.PlayerId)])), "same-player-twice");

        Assert.Null((await PastResultsAsync(clubId)).Saved);
        Assert.Empty(await UnclaimedAsync(manager, clubId));
    }

    [Fact]
    public async Task A_manager_links_an_unclaimed_Player_to_a_member_who_gets_their_games_in_every_file()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe", level: 2);
        var social = await CreatedAsync(manager, clubId);
        var file = await SavedAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]), new([new("Mo Sloe", 5)], []));
        var socialFile = await SocialPreviewAsync(clubId, social.Id, SinglesOnly([InWords(Today.AddDays(-1)), "Mo Sloe", "Pip Quill", 6, 1]));
        var admin = await factory.AdminClientAsync();
        (await SaveAsync(clubId, socialFile, socialId: social.Id)).EnsureSuccessStatusCode();
        var unclaimed = await UnclaimedIdAsync(manager, clubId, "Mo Sloe");
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        var before = (await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId];

        var offered = (await manager.GetFromJsonAsync<GetUnclaimedPlayersResponse>($"/clubs/{clubId}/unclaimed-players"))!.Members;
        Assert.Contains(offered, p => p.PlayerId == mo.PlayerId);
        Assert.DoesNotContain(offered, p => p.PlayerId == unclaimed);
        Assert.Equal(HttpStatusCode.Forbidden, (await LinkAsync(mo.Client, clubId, unclaimed, mo.PlayerId)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await LinkAsync(manager, clubId, unclaimed, mo.PlayerId)).StatusCode);

        Assert.Equal(["Pip Quill"], (await UnclaimedAsync(manager, clubId)).Select(p => p.Name));
        Assert.Equal(HttpStatusCode.NotFound, (await LinkAsync(manager, clubId, unclaimed, mo.PlayerId)).StatusCode);
        foreach (var query in new[] { "", $"?socialId={social.Id}" })
        {
            var saved = (await admin.GetFromJsonAsync<GetPastResultsResponse>($"/clubs/{clubId}/past-results{query}"))!.Saved!;
            Assert.Equal((2, 2), (saved.Names, saved.Matched));
        }

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.True((await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId] > before);

        // The member stays when the files go.
        (await admin.DeleteAsync($"/clubs/{clubId}/past-results/{file}")).EnsureSuccessStatusCode();
        (await admin.DeleteAsync($"/clubs/{clubId}/past-results/{socialFile}?socialId={social.Id}")).EnsureSuccessStatusCode();
        Assert.Contains(mo.PlayerId, (await WorkedOutAsync(manager, clubId)).Keys);
    }

    [Fact]
    public async Task A_save_from_a_page_read_before_a_link_doesnt_undo_it()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var workbook = SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]);
        await SavedAsync(clubId, workbook);
        var id = await PreviewAsync(clubId, workbook);
        var unclaimed = await UnclaimedIdAsync(manager, clubId, "Mo Sloe");
        Assert.Equal(HttpStatusCode.NoContent, (await LinkAsync(manager, clubId, unclaimed, mo.PlayerId)).StatusCode);

        await AssertRefusedAsync(await SaveExactlyAsync(clubId, id, NoChoices), "shared-name-not-picked");

        Assert.Equal(mo.PlayerId, Assert.Single((await PastResultsAsync(clubId)).EarlierPicks).PlayerId);
        // Said to be someone new after all, they are.
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, new([new("Mo Sloe", null)], []))).StatusCode);
        Assert.Equal(["Mo Sloe", "Pip Quill"], (await UnclaimedAsync(manager, clubId)).Select(p => p.Name));
    }

    [Fact]
    public async Task A_first_file_checked_before_a_link_asks_again_too()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var social = await CreatedAsync(manager, clubId);
        var socialFile = await SocialPreviewAsync(clubId, social.Id, SinglesOnly([InWords(Today.AddDays(-1)), "Mo Sloe", "Pip Quill", 6, 1]));
        (await SaveAsync(clubId, socialFile, socialId: social.Id)).EnsureSuccessStatusCode();
        var id = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]));
        Assert.Empty((await PastResultsAsync(clubId)).Preview!.NewNames);
        (await LinkAsync(manager, clubId, await UnclaimedIdAsync(manager, clubId, "Mo Sloe"), mo.PlayerId)).EnsureSuccessStatusCode();

        await AssertRefusedAsync(await SaveExactlyAsync(clubId, id, NoChoices), "shared-name-not-picked");

        Assert.Equal(["Mo Sloe"], (await PastResultsAsync(clubId)).Preview!.NewNames);
    }

    [Fact]
    public async Task Linking_takes_the_games_a_club_file_matched_by_name_alone_too()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var left = await MemberAsync(manager, clubId, "Mo Sloe");
        await SavedAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]));
        (await manager.DeleteAsync($"/clubs/{clubId}/members/{left.PlayerId}")).EnsureSuccessStatusCode();
        var social = await CreatedAsync(manager, clubId);
        var socialFile = await SocialPreviewAsync(clubId, social.Id, SinglesOnly([InWords(Today.AddDays(-1)), "Mo Sloe", "Pip Quill", 6, 1]));
        (await SaveAsync(clubId, socialFile, socialId: social.Id)).EnsureSuccessStatusCode();

        var unclaimed = await UnclaimedIdAsync(manager, clubId, "Mo Sloe");
        Assert.Equal(HttpStatusCode.NoContent, (await LinkAsync(manager, clubId, unclaimed, mo.PlayerId)).StatusCode);

        var saved = (await PastResultsAsync(clubId)).Saved!;
        Assert.Equal((2, 2), (saved.Names, saved.Matched));
    }

    [Fact]
    public async Task An_unclaimed_Player_isnt_linked_outside_the_Club_nor_to_someone_they_played_and_nothing_moves()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var (otherClubId, otherManager) = await ClubAsync();
        var outsider = await MemberAsync(otherManager, otherClubId, "Olive Ash");
        await SavedAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Maurice Sloe", 6, 0], [InWords(Today), "Mo Sloe", "Pip Quill", 6, 0]));
        var unclaimed = await UnclaimedIdAsync(manager, clubId, "Mo Sloe");
        var pip = await UnclaimedIdAsync(manager, clubId, "Pip Quill");

        await AssertRefusedAsync(await LinkAsync(manager, clubId, unclaimed, outsider.PlayerId), "not-a-club-member");
        await AssertRefusedAsync(await LinkAsync(manager, clubId, unclaimed, pip), "not-a-club-member");
        await AssertRefusedAsync(await LinkAsync(manager, clubId, unclaimed, mo.PlayerId), "same-player-twice");
        Assert.Equal(HttpStatusCode.NotFound, (await LinkAsync(otherManager, clubId, unclaimed, mo.PlayerId)).StatusCode);

        Assert.Contains(await UnclaimedAsync(manager, clubId), p => p.PlayerId == unclaimed);
        var saved = (await PastResultsAsync(clubId)).Saved!;
        Assert.Equal((3, 3), (saved.Names, saved.Matched));
    }

    [Fact]
    public async Task A_game_already_in_another_file_or_a_Social_isnt_counted_twice_under_another_name()
    {
        var (clubId, manager, social, _) = await DrawingAsync("ABC", "", ("keepScores", true));
        var mo = await MemberAsync(manager, clubId, "Maurice Sloe");
        var other = (await CreatedAsync(manager, clubId, Settings("Second"))).Id;
        var inTheSocial = await SocialPreviewAsync(clubId, other, SinglesOnly([InWords(Today), "Pip Quill", "Maurice Sloe", 2, 6]));
        (await SaveAsync(clubId, inTheSocial, socialId: other)).EnsureSuccessStatusCode();

        // The same game the other way round: as someone new it's another, and as Maurice it's the same.
        var file = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Mo Sloe", "Pip Quill", 6, 2]));
        await AssertRefusedAsync(await SaveAsync(clubId, file, new([], [new("Mo Sloe", mo.PlayerId)])), "past-results-overlap");
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, file)).StatusCode);
        var unclaimed = await UnclaimedIdAsync(manager, clubId, "Mo Sloe");
        await AssertRefusedAsync(await LinkAsync(manager, clubId, unclaimed, mo.PlayerId), "past-results-overlap");
        Assert.Contains(await UnclaimedAsync(manager, clubId), p => p.PlayerId == unclaimed);

        // A game scored in a Social, by the guest credited to a member the file has under a third name.
        var game = await DrawnWithLouAsync(manager, social);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, social, Today, game, 6, 2);
        var path = $"/clubs/{clubId}/members/{mo.PlayerId}/guest-results";
        var guest = Assert.Single((await manager.GetFromJsonAsync<GetGuestResultsResponse>($"{path}?q=Lou"))!.Results);
        (await manager.PutAsJsonAsync(path, new SetGuestCreditRequest(true, [new(game, guest.Place)]))).EnsureSuccessStatusCode();
        var scored = await PreviewAsync(clubId, ReversedGame("Big Mo"));
        await AssertRefusedAsync(await SaveAsync(clubId, scored, new([], [new("Big Mo", mo.PlayerId)])), "past-results-overlap");
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, scored)).StatusCode);
    }
}
