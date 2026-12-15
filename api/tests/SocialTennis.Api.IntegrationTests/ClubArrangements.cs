using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// What tests in a Club set up first, through the API as it happens for real: the Club, its manager, and a Player let
/// into it. A base class, so that a test reads <c>await NewClubAsync(manager)</c>; a League's is
/// <see cref="LeagueArrangements"/>, and a member with their User is <see cref="PeopleArrangements"/>.
/// </summary>
public abstract class ClubArrangements
{
    /// <summary>
    /// The test class's app. Each class hands over the factory it was given: a constructor parameter here would be
    /// captured twice, once by each class (CS9107).
    /// </summary>
    protected abstract AuthTestFactory Host { get; }

    /// <summary>A Club of its own, so nothing of another test's shows up in this one's, with these managers.</summary>
    protected async Task<Guid> NewClubAsync(params HttpClient[] managers)
    {
        var admin = await Host.AdminClientAsync();
        var created = await admin.PostAsJsonAsync("/clubs", new { name = $"Club {Guid.NewGuid():N}" });
        created.EnsureSuccessStatusCode();
        var id = (await created.Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        foreach (var manager in managers)
        {
            await Host.MakeManagerAsync(manager, id);
        }

        return id;
    }

    /// <summary>A Club of its own, and a fresh manager of it.</summary>
    protected virtual async Task<(Guid ClubId, HttpClient Manager)> ClubAsync()
    {
        var clubId = await NewClubAsync();
        return (clubId, await Host.CreateManagerClientAsync(clubId));
    }

    /// <summary>
    /// A Player of <paramref name="client"/>'s User who asks to join the Club, and whom its manager lets in unless
    /// <paramref name="approved"/> says to leave them waiting.
    /// </summary>
    protected async Task<Guid> PlayerInClubAsync(
        HttpClient client, HttpClient manager, Guid clubId, string name, string? gender = null, bool approved = true)
    {
        var created = await client.PostAsJsonAsync("/players", new { name, gender });
        created.EnsureSuccessStatusCode();
        var playerId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await Host.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        if (approved)
        {
            (await manager.PutAsync($"/clubs/{clubId}/members/{playerId}/approval", null)).EnsureSuccessStatusCode();
        }

        return playerId;
    }

    /// <summary>The Club's manager gives a member a Level.</summary>
    protected static async Task LevelAsync(HttpClient manager, Guid clubId, Guid playerId, int level) =>
        (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{playerId}/level", new { level })).EnsureSuccessStatusCode();
}
