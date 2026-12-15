namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// What tests of a League set up first: members as these tests take them, a client and a Player, and members the
/// manager puts straight in. A member with their User, to give a role to, is <see cref="PeopleArrangements"/>.
/// </summary>
public abstract class LeagueArrangements : ClubArrangements
{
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
}
