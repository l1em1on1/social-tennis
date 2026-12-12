using System.Net.Http.Json;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A Player's two calls through a Club's join link. The code goes in the body, as the web sends it.</summary>
internal static class JoinLinkRequests
{
    /// <summary>Which Club the link names: what the join page shows.</summary>
    public static Task<HttpResponseMessage> LookUpJoinLinkAsync(this HttpClient client, string code) =>
        client.PostAsJsonAsync("/join-links/club", new { code });

    /// <summary>The Player asks to join the Club the link names.</summary>
    public static Task<HttpResponseMessage> AskThroughJoinLinkAsync(this HttpClient client, string code, Guid playerId) =>
        client.PutAsJsonAsync($"/join-links/members/{playerId}", new { code });
}
