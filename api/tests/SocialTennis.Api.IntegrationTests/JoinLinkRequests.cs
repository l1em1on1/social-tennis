using System.Net.Http.Json;

namespace SocialTennis.Api.IntegrationTests;

internal static class JoinLinkRequests
{
    public static Task<HttpResponseMessage> LookUpJoinLinkAsync(this HttpClient client, string code) =>
        client.PostAsJsonAsync("/join-links/club", new { code });

    public static Task<HttpResponseMessage> AskThroughJoinLinkAsync(this HttpClient client, string code, Guid playerId) =>
        client.PutAsJsonAsync($"/join-links/members/{playerId}", new { code });
}
