using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// What tests in a Club set up first, through the API as it happens for real: the Club, its manager, a Player let into
/// it, a court, and a League. A base class, so that a test reads <c>await NewClubAsync(manager)</c>; a member as a
/// League's tests take one is <see cref="LeagueArrangements"/>, and a member with their User is
/// <see cref="PeopleArrangements"/>.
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
        var id = await Host.NewClubAsync();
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

    /// <summary>A Player of <paramref name="client"/>'s User, in no Club yet.</summary>
    protected static async Task<Guid> NewPlayerAsync(HttpClient client, string name, string? gender = null)
    {
        var created = await client.PostAsJsonAsync("/players", new { name, gender });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
    }

    /// <summary>
    /// A Player of <paramref name="client"/>'s User who asks to join the Club, and whom its manager lets in unless
    /// <paramref name="approved"/> says to leave them waiting.
    /// </summary>
    protected async Task<Guid> PlayerInClubAsync(
        HttpClient client, HttpClient manager, Guid clubId, string name, string? gender = null, bool approved = true)
    {
        var playerId = await NewPlayerAsync(client, name, gender);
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

    /// <summary>
    /// The Club's court 1, for a Social to pick: added, or the one there already where a Club is shared by a test
    /// class's tests.
    /// </summary>
    protected static async Task<Guid> CourtOneAsync(HttpClient manager, Guid clubId)
    {
        var added = await manager.PostAsJsonAsync($"/clubs/{clubId}/courts", new { number = 1, surface = "Astro", lights = false });
        if (added.StatusCode != HttpStatusCode.Conflict)
        {
            added.EnsureSuccessStatusCode();
            return (await added.Content.ReadFromJsonAsync<AddClubCourtResponse>())!.Id;
        }

        var courts = await manager.GetFromJsonAsync<GetClubCourtsResponse>($"/clubs/{clubId}/courts");
        return courts!.Courts.Single(c => c.Number == 1).Id;
    }

    /// <summary>For <see cref="ALeague"/>'s roll: Manual in a Divisional League, and none in any other, which has no roll.</summary>
    protected const string RollOfItsStructure = "of its structure";

    /// <summary>
    /// The body that creates a League: one the API takes, unless an argument says otherwise. Internal too, for a test
    /// class with a host of its own per test.
    /// </summary>
    protected internal static object ALeague(
        string type = "SinglesMixed",
        string structure = "Divisional",
        string? stageRoll = RollOfItsStructure,
        object? stageLength = null,
        object? scoreFormat = null,
        string name = "Winter Singles",
        int? divisionSize = null,
        string? standingsMode = null,
        string startDate = "2026-12-01",
        string endDate = "2027-03-31",
        bool? substitutesAllowed = null) => new
        {
            name,
            type,
            structure,
            divisionSize,
            standingsMode,
            startDate,
            endDate,
            stageLength = stageLength ?? new { count = 1, unit = "Months" },
            stageRoll = stageRoll == RollOfItsStructure ? (structure == "Divisional" ? "Manual" : null) : stageRoll,
            scoreFormat = scoreFormat ?? new { gamesPerSet = 6, setsPerGame = 1, matchTiebreakDecider = false },
            substitutesAllowed,
        };

    /// <summary>The manager creates a League in the Club: <see cref="ALeague"/>'s, unless given another body.</summary>
    protected internal static async Task<Guid> CreateLeagueAsync(HttpClient manager, Guid clubId, object? league = null)
    {
        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/leagues", league ?? ALeague());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;
    }

    /// <summary>The manager creates a League of this type in the Club.</summary>
    protected static Task<Guid> CreateLeagueAsync(
        HttpClient manager, Guid clubId, string type, string structure = "Divisional", int? divisionSize = null) =>
        CreateLeagueAsync(manager, clubId, ALeague(type, structure, divisionSize: divisionSize));

    /// <summary>The League as this client reads it.</summary>
    protected static async Task<GetLeagueResponse> LeagueAsync(HttpClient client, Guid leagueId) =>
        (await client.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!;

    /// <summary>The Team the Player is in.</summary>
    protected static Guid TeamOf(GetLeagueResponse league, Guid playerId) =>
        league.Teams.Single(t => t.PlayerIds.Contains(playerId)).Id;

    /// <summary>A date as the API's routes and bodies take one.</summary>
    protected static string Iso(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>The signed-in User, as they read themselves.</summary>
    protected static async Task<GetCurrentUserResponse> MeAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;

    /// <summary>The signed-in User's Players.</summary>
    protected static async Task<IReadOnlyList<PlayerSummary>> PlayersAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetPlayersResponse>("/players"))!.Players;
}
