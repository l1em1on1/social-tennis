using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

public abstract class PeopleArrangements : ClubArrangements
{
    protected sealed record Person(HttpClient Client, Guid UserId, Guid PlayerId);

    protected async Task<Person> MemberAsync(
        HttpClient manager, Guid clubId, string name, PlayerGender? gender = null, int? level = null, bool approved = true)
    {
        var client = await Host.CreateSignedInClientAsync();
        var playerId = await PlayerInClubAsync(client, manager, clubId, name, gender?.ToString(), approved);
        if (level is { } value)
        {
            await LevelAsync(manager, clubId, playerId, value);
        }

        var me = (await MeAsync(client));
        return new Person(client, me.UserId, playerId);
    }
}
