using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>What tests of who runs what set up first: a member together with their User, to give a role to.</summary>
public abstract class PeopleArrangements : ClubArrangements
{
    protected sealed record Person(HttpClient Client, Guid UserId, Guid PlayerId);

    /// <summary>
    /// A fresh User with one Player of that name, its Gender as they give it, approved into the Club unless told
    /// otherwise, with the Level its manager gives them if any.
    /// </summary>
    protected async Task<Person> MemberAsync(
        HttpClient manager, Guid clubId, string name, PlayerGender? gender = null, int? level = null, bool approved = true)
    {
        var client = await Host.CreateSignedInClientAsync();
        var playerId = await PlayerInClubAsync(client, manager, clubId, name, gender?.ToString(), approved);
        if (level is { } value)
        {
            await LevelAsync(manager, clubId, playerId, value);
        }

        var me = (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        return new Person(client, me.UserId, playerId);
    }
}
