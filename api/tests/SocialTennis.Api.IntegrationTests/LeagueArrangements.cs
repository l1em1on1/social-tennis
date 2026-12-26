namespace SocialTennis.Api.IntegrationTests;

public abstract class LeagueArrangements : ClubArrangements
{
    protected async Task<(HttpClient Client, Guid PlayerId)> MemberAsync(HttpClient manager, Guid clubId, string name = "Sam", string? gender = null)
    {
        var client = await Host.CreateSignedInClientAsync();
        return (client, await PlayerInClubAsync(client, manager, clubId, name, gender));
    }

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
