using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>What tests of a League set up first: the League, and the members who ask to join it or are put in.</summary>
public abstract class LeagueArrangements : ClubArrangements
{
    /// <summary>For <see cref="ALeague"/>'s roll: Manual in a Divisional League, and none in any other, which has no roll.</summary>
    protected const string RollOfItsStructure = "of its structure";

    /// <summary>The body that creates a League: one the API takes, unless an argument says otherwise.</summary>
    protected static object ALeague(
        string type = "SinglesMixed",
        string structure = "Divisional",
        string? stageRoll = RollOfItsStructure,
        object? stageLength = null,
        object? scoreFormat = null,
        string name = "Winter Singles",
        int? divisionSize = null,
        string? standingsMode = null) => new
        {
            name,
            type,
            structure,
            divisionSize,
            standingsMode,
            startDate = "2026-12-01",
            endDate = "2027-03-31",
            stageLength = stageLength ?? new { count = 1, unit = "Months" },
            stageRoll = stageRoll == RollOfItsStructure ? (structure == "Divisional" ? "Manual" : null) : stageRoll,
            scoreFormat = scoreFormat ?? new { gamesPerSet = 6, setsPerGame = 1, matchTiebreakDecider = false },
        };

    /// <summary>The manager creates a League in the Club: <see cref="ALeague"/>'s, unless given another body.</summary>
    protected static async Task<Guid> CreateLeagueAsync(HttpClient manager, Guid clubId, object? league = null)
    {
        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/leagues", league ?? ALeague());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;
    }

    /// <summary>The manager creates a League of this type in the Club.</summary>
    protected static Task<Guid> CreateLeagueAsync(
        HttpClient manager, Guid clubId, string type, string structure = "Divisional", int? divisionSize = null) =>
        CreateLeagueAsync(manager, clubId, ALeague(type, structure, divisionSize: divisionSize));

    /// <summary>A fresh User with one Player, approved into the Club.</summary>
    protected async Task<(HttpClient Client, Guid PlayerId)> MemberAsync(HttpClient manager, Guid clubId, string name = "Sam", string? gender = null)
    {
        var client = await Host.CreateSignedInClientAsync();
        return (client, await PlayerInClubAsync(client, manager, clubId, name, gender));
    }

    /// <summary>A Club member the manager puts straight into the League, with a Level if given one.</summary>
    protected async Task<(HttpClient Client, Guid PlayerId)> ParticipantAsync(
        HttpClient manager, Guid clubId, Guid leagueId, string name, int? level = null)
    {
        var member = await MemberAsync(manager, clubId, name);
        if (level is { } value)
        {
            await LevelAsync(manager, clubId, member.PlayerId, value);
        }

        (await manager.PutAsync($"/leagues/{leagueId}/participants/{member.PlayerId}", null)).EnsureSuccessStatusCode();
        return member;
    }

    /// <summary>The League as its manager reads it.</summary>
    protected static async Task<GetLeagueResponse> LeagueAsync(HttpClient manager, Guid leagueId) =>
        (await manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!;

    /// <summary>The Team the Player is in.</summary>
    protected static Guid TeamOf(GetLeagueResponse league, Guid playerId) =>
        league.Teams.Single(t => t.PlayerIds.Contains(playerId)).Id;
}
