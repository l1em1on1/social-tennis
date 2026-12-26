using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

internal static class ClubReads
{
    public static async Task<GetClubResponse> GetClubAsync(this HttpClient manager, Guid clubId) =>
        (await manager.GetFromJsonAsync<GetClubResponse>($"/clubs/{clubId}"))!;

    /// <summary>However many pages they take: the tests of a class share a Club.</summary>
    public static async Task<IReadOnlyList<ClubMember>> GetClubMembersAsync(this HttpClient manager, Guid clubId)
    {
        var members = new List<ClubMember>();
        while (true)
        {
            var page = (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members?limit=100&offset={members.Count}"))!;
            members.AddRange(page.Members);
            if (page.Members.Count == 0 || members.Count >= page.Page.Total)
            {
                return members;
            }
        }
    }

    public static async Task<IReadOnlyList<ClubInviteSummary>> GetClubInvitesAsync(this HttpClient manager, Guid clubId) =>
        (await manager.GetFromJsonAsync<GetClubInvitesResponse>($"/clubs/{clubId}/invites"))!.Invites;
}
