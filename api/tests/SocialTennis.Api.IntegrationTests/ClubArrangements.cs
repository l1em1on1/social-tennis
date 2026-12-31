using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A member as a League's tests take one is <see cref="LeagueArrangements"/>, and a member with their User is
/// <see cref="PeopleArrangements"/>.
/// </summary>
public abstract class ClubArrangements
{
    /// <summary>
    /// The test class's app. Each class hands over the factory it was given: a constructor parameter here would be
    /// captured twice, once by each class (CS9107).
    /// </summary>
    protected abstract AuthTestFactory Host { get; }

    /// <summary>The refusal's code, once the answer has the status it should.</summary>
    protected static async Task<string?> ProblemTypeAsync(HttpResponseMessage response, HttpStatusCode status)
    {
        Assert.Equal(status, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ProblemDetails>())!.Type;
    }

    protected static Task<string?> ConflictTypeAsync(HttpResponseMessage response) =>
        ProblemTypeAsync(response, HttpStatusCode.Conflict);

    protected async Task<Guid> NewClubAsync(params HttpClient[] managers)
    {
        var id = await Host.NewClubAsync();
        foreach (var manager in managers)
        {
            await Host.MakeManagerAsync(manager, id);
        }

        return id;
    }

    protected virtual async Task<(Guid ClubId, HttpClient Manager)> ClubAsync()
    {
        var clubId = await NewClubAsync();
        return (clubId, await Host.CreateManagerClientAsync(clubId));
    }

    protected static async Task<Guid> NewPlayerAsync(HttpClient client, string name, string? gender = null)
    {
        var created = await client.PostAsJsonAsync("/players", new { name, gender });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
    }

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

    protected static async Task LevelAsync(HttpClient manager, Guid clubId, Guid playerId, int level) =>
        (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{playerId}/level", new { level })).EnsureSuccessStatusCode();

    /// <summary>Added, or the one there already where a test class's tests share a Club.</summary>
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

    /// <summary>Internal too, for a test class with a host of its own per test.</summary>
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
        bool? substitutesAllowed = null,
        bool? confirmScores = null) => new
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
            confirmScores,
        };

    protected internal static async Task<Guid> CreateLeagueAsync(HttpClient manager, Guid clubId, object? league = null)
    {
        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/leagues", league ?? ALeague());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;
    }

    protected static Task<Guid> CreateLeagueAsync(
        HttpClient manager, Guid clubId, string type, string structure = "Divisional", int? divisionSize = null) =>
        CreateLeagueAsync(manager, clubId, ALeague(type, structure, divisionSize: divisionSize));

    protected static async Task<GetLeagueResponse> LeagueAsync(HttpClient client, Guid leagueId) =>
        (await client.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!;

    protected static Guid TeamOf(GetLeagueResponse league, Guid playerId) =>
        league.Teams.Single(t => t.PlayerIds.Contains(playerId)).Id;

    protected static string Iso(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    protected static async Task<GetCurrentUserResponse> MeAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;

    protected static async Task<IReadOnlyList<PlayerSummary>> PlayersAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetPlayersResponse>("/players"))!.Players;
}
