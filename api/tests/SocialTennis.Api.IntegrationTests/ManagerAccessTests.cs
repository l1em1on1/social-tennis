using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Every operation the API has, and what each kind of caller gets from it (ADR-0017). A new endpoint fails the first
/// test until it is listed here, so leaving a route open to any signed-in User is a reviewed line in this file.
/// </summary>
public partial class ManagerAccessTests(ManagerAccessTests.Factory factory) : LeagueArrangements, IClassFixture<ManagerAccessTests.Factory>
{
    protected override AuthTestFactory Host => factory;

    private const string Anonymous = "anonymous";
    private const string SignedIn = "signed in";

    private static readonly Dictionary<string, string> Operations = new()
    {
        ["GET /health"] = Anonymous,
        ["GET /health/ready"] = Anonymous,
        ["GET /openapi/{documentName}.json"] = Anonymous,
        ["POST /auth/magic-link"] = Anonymous,
        ["POST /auth/sessions"] = Anonymous,
        ["POST /auth/sessions/code"] = Anonymous,
        ["GET /auth/me"] = SignedIn,
        ["DELETE /auth/sessions/current"] = SignedIn,

        ["GET /clubs"] = Policies.AnyManager,
        ["POST /clubs"] = Policies.Admin,
        ["GET /clubs/{clubId}"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/stats"] = SignedIn,
        ["POST /clubs/{clubId}/recalculate-ratings"] = Policies.Admin,
        ["PUT /clubs/{clubId}"] = Policies.Admin,
        ["PUT /clubs/{clubId}/managers/{userId}"] = Policies.Admin,
        ["DELETE /clubs/{clubId}/managers/{userId}"] = Policies.Admin,
        ["PUT /clubs/{clubId}/league-managers/{userId}"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/league-managers/{userId}"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/social-managers/{userId}"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/social-managers/{userId}"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/coaching-managers/{userId}"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/coaching-managers/{userId}"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/members"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/members/{playerId}/guest-results"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/members/{playerId}/guest-results"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/members/{playerId}/approval"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/members/{playerId}"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/members/{playerId}/level"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/ratings"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/rating-switch"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/challenge-switch"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/challenge-results"] = Policies.ClubManager,
        ["POST /clubs/{clubId}/players"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/invites"] = Policies.ClubManager,
        ["POST /clubs/{clubId}/invites"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/invites/{inviteId}"] = Policies.ClubManager,
        ["GET /clubs/{clubId}/join-link"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/join-link"] = Policies.ClubManager,
        ["POST /clubs/{clubId}/join-link/reset"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/join-link"] = Policies.ClubManager,
        // Its courts: its managers' to list, change and close, and seen by whoever sees its Socials, to pick a Social's.
        ["GET /clubs/{clubId}/courts"] = Policies.SocialViewer,
        ["POST /clubs/{clubId}/courts"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/courts/{courtId}"] = Policies.ClubManager,
        ["POST /clubs/{clubId}/courts/{courtId}/closures"] = Policies.ClubManager,
        ["PUT /clubs/{clubId}/courts/{courtId}/closures/{closureId}"] = Policies.ClubManager,
        ["DELETE /clubs/{clubId}/courts/{courtId}/closures/{closureId}"] = Policies.ClubManager,
        ["POST /join-links/club"] = SignedIn,
        ["PUT /join-links/members/{playerId}"] = SignedIn,

        ["GET /players"] = SignedIn,
        ["POST /players"] = SignedIn,
        ["PUT /players/{playerId}"] = SignedIn,
        ["GET /players/{playerId}/default-times"] = SignedIn,
        ["PUT /players/{playerId}/default-times"] = SignedIn,
        ["DELETE /players/{playerId}/clubs/{clubId}"] = SignedIn,
        ["GET /players/{playerId}/leagues"] = SignedIn,
        ["GET /players/{playerId}/games"] = SignedIn,

        ["GET /users"] = Policies.Admin,
        ["PUT /users/{userId}/roles/{role}"] = Policies.Admin,
        ["DELETE /users/{userId}/roles/{role}"] = Policies.Admin,
        ["DELETE /users/{userId}"] = Policies.Admin,

        ["GET /clubs/{clubId}/leagues"] = Policies.ClubStaff,
        ["DELETE /clubs/{clubId}/leagues/{leagueId}"] = Policies.Admin,
        ["POST /clubs/{clubId}/leagues"] = Policies.LeagueCreator,
        ["GET /leagues/{leagueId}"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/substitutes"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/confirm-scores"] = Policies.LeagueManager,
        // Who runs it: its Club's managers say, and so do its own, who add only League managers and can't take
        // it from themselves; the handler asks which they are.
        ["PUT /leagues/{leagueId}/managers/{userId}"] = Policies.LeagueManager,
        ["DELETE /leagues/{leagueId}/managers/{userId}"] = Policies.LeagueManager,
        ["GET /leagues/{leagueId}/addable-managers"] = Policies.LeagueManager,
        ["GET /leagues/{leagueId}/addable-players"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/participants/{playerId}"] = Policies.LeagueManager,
        ["DELETE /leagues/{leagueId}/participants/{playerId}"] = Policies.LeagueManager,
        ["POST /leagues/{leagueId}/teams"] = Policies.LeagueManager,
        ["DELETE /leagues/{leagueId}/teams/{teamId}"] = Policies.LeagueManager,
        ["GET /leagues/{leagueId}/start"] = Policies.LeagueManager,
        ["POST /leagues/{leagueId}/start"] = Policies.LeagueManager,
        ["GET /leagues/{leagueId}/close"] = Policies.LeagueManager,
        ["POST /leagues/{leagueId}/close"] = Policies.LeagueManager,
        ["POST /leagues/{leagueId}/moves"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/join-requests/{playerId}/approval"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/join-requests/{playerId}/rejection"] = Policies.LeagueManager,
        // The League's Players and its managers: the handler asks the same rule, and answers 404 to anyone else.
        ["GET /leagues/{leagueId}/stats"] = SignedIn,
        ["GET /leagues/{leagueId}/ladder"] = SignedIn,
        ["POST /leagues/{leagueId}/players/{playerId}/withdrawal"] = SignedIn,
        ["DELETE /leagues/{leagueId}/players/{playerId}/withdrawal"] = SignedIn,
        ["PUT /leagues/{leagueId}/withdrawals/{requestId}"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/teams/{teamId}/withdrawal"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/teams/{teamId}/partner"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/teams/{teamId}/leaving"] = Policies.LeagueManager,
        ["DELETE /leagues/{leagueId}/teams/{teamId}/leaving"] = Policies.LeagueManager,
        ["PUT /leagues/{leagueId}/players/{playerId}/tie-marks"] = SignedIn,
        ["GET /leagues/{leagueId}/players/{playerId}/availability"] = SignedIn,
        ["PUT /leagues/{leagueId}/players/{playerId}/availability"] = SignedIn,
        ["POST /leagues/{leagueId}/join-requests/{playerId}"] = SignedIn,
        ["DELETE /leagues/{leagueId}/join-requests/{playerId}"] = SignedIn,

        // The same three: the Game's League's Players and managers, and whoever plays it.
        ["GET /games/{gameId}"] = SignedIn,
        ["PUT /games/{gameId}/players/{playerId}/date"] = SignedIn,
        ["POST /games/{gameId}/players/{playerId}/score"] = SignedIn,
        ["PUT /games/{gameId}/players/{playerId}/score"] = SignedIn,
        ["PUT /games/{gameId}/players/{playerId}/score/confirmed"] = SignedIn,
        ["PUT /games/{gameId}/players/{playerId}/score/query"] = SignedIn,
        ["PUT /games/{gameId}/players/{playerId}/score/query/accepted"] = SignedIn,
        // A regular of the Game, or a manager of its League acting as no Player: the handler asks, and hides the Game from anyone else.
        ["PUT /games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}"] = SignedIn,
        ["DELETE /games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}"] = SignedIn,
        ["GET /games/{gameId}/players/{playerId}/substitute-candidates"] = SignedIn,
        ["PUT /games/{gameId}/substitutes/{replacedPlayerId}"] = SignedIn,
        ["DELETE /games/{gameId}/substitutes/{replacedPlayerId}"] = SignedIn,
        ["GET /games/{gameId}/substitute-candidates"] = SignedIn,
        ["PUT /games/{gameId}/score/override"] = Policies.LeagueManager,
        ["POST /games/{gameId}/score/record"] = Policies.LeagueManager,
        ["PUT /games/{gameId}/not-played"] = Policies.LeagueManager,
        ["DELETE /games/{gameId}/not-played"] = Policies.LeagueManager,

        // Socials: seen by the Club's members, run by its Social managers and managers.
        ["GET /clubs/{clubId}/socials"] = Policies.SocialViewer,
        ["DELETE /clubs/{clubId}/socials/{socialId}"] = Policies.Admin,
        ["POST /clubs/{clubId}/socials"] = Policies.SocialCreator,
        // The signed-in User's own Clubs' Socials, with no Club in the path to be anyone else's.
        ["GET /socials"] = SignedIn,
        ["GET /socials/{socialId}"] = Policies.SocialViewer,
        ["PUT /socials/{socialId}"] = Policies.SocialManager,
        ["POST /socials/{socialId}/end"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/followers/{playerId}"] = Policies.SocialViewer,
        // Who runs it: its Club's managers and its own say, giving it only to Social managers.
        ["PUT /socials/{socialId}/managers/{userId}"] = Policies.SocialManager,
        ["DELETE /socials/{socialId}/managers/{userId}"] = Policies.SocialManager,
        ["GET /socials/{socialId}/addable-managers"] = Policies.SocialManager,
        // Its invitations, its managers': the Club's members to invite, someone invited, and someone taken off.
        ["GET /socials/{socialId}/invitations"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/invitations/{playerId}"] = Policies.SocialManager,
        ["DELETE /socials/{socialId}/invitations/{playerId}"] = Policies.SocialManager,
        ["GET /socials/{socialId}/stats"] = Policies.SocialViewer,
        ["GET /socials/{socialId}/sessions"] = Policies.SocialViewer,
        ["GET /socials/{socialId}/sessions/{date}"] = Policies.SocialViewer,
        ["PUT /socials/{socialId}/sessions/{date}"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/sessions/{date}/cancelled"] = Policies.SocialManager,
        ["DELETE /socials/{socialId}/sessions/{date}/cancelled"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/sessions/{date}/open"] = Policies.SocialManager,
        ["POST /socials/{socialId}/sessions/{date}/calls"] = Policies.SocialManager,
        // A Player's own reply: one the User holds, a member of the Social's Club. The handler asks, and answers 404 to anyone else.
        ["PUT /socials/{socialId}/sessions/{date}/replies/{playerId}"] = SignedIn,
        // A week's list, its manager's to change: names of the Club's members to add, the order, a member or a guest added, anyone taken off.
        ["GET /socials/{socialId}/sessions/{date}/addable-players"] = Policies.SocialManager,
        // Who said Out, and who hasn't said: nobody else's to see.
        ["GET /socials/{socialId}/sessions/{date}/other-replies"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/sessions/{date}/list"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/sessions/{date}/list/players/{playerId}"] = Policies.SocialManager,
        ["POST /socials/{socialId}/sessions/{date}/list/guests"] = Policies.SocialManager,
        ["DELETE /socials/{socialId}/sessions/{date}/list/{entryId}"] = Policies.SocialManager,
        // A week's draw, its manager's: made, taken away, two places swapped in a round, someone waiting given a place.
        ["PUT /socials/{socialId}/sessions/{date}/draw"] = Policies.SocialManager,
        ["DELETE /socials/{socialId}/sessions/{date}/draw"] = Policies.SocialManager,
        ["POST /socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps"] = Policies.SocialManager,
        ["PUT /socials/{socialId}/sessions/{date}/draw/places/{place}"] = Policies.SocialManager,
        // Scores: whoever sees the Social, and the handler asks who's in the game, or runs it; a 403 otherwise.
        ["PUT /socials/{socialId}/sessions/{date}/games/{gameId}/score"] = Policies.SocialViewer,
        ["POST /socials/{socialId}/sessions/{date}/games"] = Policies.SocialViewer,

        // Notifications: the signed-in User's own, and their switch, with no User in the path to be anyone else's.
        ["GET /notifications/preference"] = SignedIn,
        ["PUT /notifications/preference"] = SignedIn,
        ["PUT /notifications/preference/groups/{group}"] = SignedIn,
        ["GET /notifications"] = SignedIn,
        ["GET /notifications/unread-count"] = SignedIn,
        ["PUT /notifications/read"] = SignedIn,
        ["GET /notifications/device"] = SignedIn,
        ["PUT /notifications/device"] = SignedIn,
        ["DELETE /notifications/device"] = SignedIn,

        // A Club's Past results: an Admin's, not its managers'.
        ["GET /clubs/{clubId}/past-results"] = Policies.Admin,
        ["POST /clubs/{clubId}/past-results"] = Policies.Admin,
        ["PUT /clubs/{clubId}/past-results/{uploadId}"] = Policies.Admin,
        ["DELETE /clubs/{clubId}/past-results/{uploadId}"] = Policies.Admin,
        // The unclaimed Players saving them makes: its managers' only, to see and give to the person.
        ["GET /clubs/{clubId}/unclaimed-players"] = Policies.ClubManager,
        ["POST /clubs/{clubId}/unclaimed-players/{playerId}/claim"] = Policies.ClubManager,
        ["POST /clubs/{clubId}/unclaimed-players/{playerId}/link"] = Policies.ClubManager,

        // A Club's coaching: its members', who see how many are in, and its coaching managers', who see who.
        ["GET /coaching"] = SignedIn,
        ["GET /clubs/{clubId}/coaching"] = Policies.CoachingManager,
        ["POST /clubs/{clubId}/coaching/sessions"] = Policies.CoachingManager,
        ["PUT /clubs/{clubId}/coaching/sessions/{sessionId}"] = Policies.CoachingManager,
        ["DELETE /clubs/{clubId}/coaching/sessions/{sessionId}"] = Policies.CoachingManager,
        ["GET /clubs/{clubId}/coaching/sessions/{sessionId}/other-replies"] = Policies.CoachingManager,
        ["PUT /clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/cancelled"] = Policies.CoachingManager,
        ["DELETE /clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/cancelled"] = Policies.CoachingManager,
        ["POST /clubs/{clubId}/coaching/coaches"] = Policies.CoachingManager,
        ["PUT /clubs/{clubId}/coaching/coaches/{coachId}"] = Policies.CoachingManager,
        ["DELETE /clubs/{clubId}/coaching/coaches/{coachId}"] = Policies.CoachingManager,
        // The handler answers 404 for a Player who isn't the User's, or isn't in the Club.
        ["PUT /clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/players/{playerId}"] = SignedIn,
        ["PUT /clubs/{clubId}/coaching/sessions/{sessionId}/followers/{playerId}"] = SignedIn,

        // Challenges: the handler answers 404 to anyone without a Player in it, a manager or an Admin too.
        ["GET /clubs/{clubId}/players/{playerId}/challenge-candidates"] = SignedIn,
        ["POST /clubs/{clubId}/players/{playerId}/challenges"] = SignedIn,
        ["GET /players/{playerId}/challenges"] = SignedIn,
        ["GET /players/{playerId}/challenge-results"] = SignedIn,
        ["GET /challenges/{challengeId}"] = SignedIn,
        ["PUT /challenges/{challengeId}/players/{playerId}/accepted"] = SignedIn,
        ["PUT /challenges/{challengeId}/players/{playerId}/declined"] = SignedIn,
        ["PUT /challenges/{challengeId}/players/{playerId}/date"] = SignedIn,
        ["PUT /challenges/{challengeId}/players/{playerId}/cancelled"] = SignedIn,
        ["PUT /challenges/{challengeId}/players/{playerId}/score"] = SignedIn,
        ["PUT /challenges/{challengeId}/players/{playerId}/score/confirmed"] = SignedIn,
    };

    [Fact]
    public void Every_operation_says_who_may_call_it()
    {
        var actual = factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .SelectMany(endpoint => (endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods ?? ["GET"])
                .Select(method => ($"{method} {Path(endpoint)}", WhoMayCall(endpoint))))
            .ToDictionary(operation => operation.Item1, operation => operation.Item2);

        Assert.Equal(
            Operations.OrderBy(o => o.Key, StringComparer.Ordinal),
            actual.OrderBy(o => o.Key, StringComparer.Ordinal));
    }

    [Fact]
    public async Task Each_kind_of_caller_gets_what_the_table_says()
    {
        var world = await WorldAsync();
        var wrong = new List<string>();
        foreach (var (operation, policy) in Operations.Where(o => o.Value is not (Anonymous or SignedIn)))
        {
            foreach (var (who, client) in world.Callers)
            {
                var expected = Expected(policy, who);
                var answer = await AskAsync(client, operation, world.Ids);
                if (answer != expected)
                {
                    wrong.Add($"{operation} ({policy}) for {who}: {answer}, not {expected}");
                }
            }
        }

        Assert.True(wrong.Count == 0, string.Join(Environment.NewLine, wrong));
    }

    [Fact]
    public async Task Every_policys_refusal_is_in_the_contract()
    {
        using var client = factory.CreateClient();
        using var document = JsonDocument.Parse(await client.GetStringAsync("/openapi/v1.json"));
        var paths = document.RootElement.GetProperty("paths");

        bool Declares(string operation, string status)
        {
            var parts = operation.Split(' ');
            return paths.GetProperty(parts[1]).GetProperty(parts[0].ToLowerInvariant())
                .GetProperty("responses").TryGetProperty(status, out _);
        }

        var guarded = Operations.Where(o => o.Value is not (Anonymous or SignedIn)).ToList();
        Assert.DoesNotContain(guarded, o => !Declares(o.Key, "403"));
        Assert.DoesNotContain(guarded, o => o.Value is not (Policies.Admin or Policies.AnyManager) && !Declares(o.Key, "404"));
    }

    [Fact]
    public async Task An_invitation_only_Social_is_hidden_on_each_of_its_routes_from_whoever_does_not_see_it()
    {
        var world = await WorldAsync();
        (await world.Callers["the Club's manager"].PutAsJsonAsync($"/socials/{world.Ids["socialId"]}", new
        {
            name = "Social Boss's Social",
            startTime = "19:00",
            endTime = "21:00",
            roundMinutes = 20,
            courtIds = new[] { world.Ids["courtId"] },
            format = "FullRedraw",
            singles = "None",
            invitationOnly = true,
        })).EnsureSuccessStatusCode();
        var wrong = new List<string>();
        foreach (var (operation, policy) in Operations.Where(o => o.Key.Contains("{socialId}", StringComparison.Ordinal) && o.Value is not (Anonymous or SignedIn)))
        {
            foreach (var (who, client) in world.Callers)
            {
                // Only those who run it see it, so its managers' routes, like the rest, are as for a Social that isn't there.
                var expected = policy == Policies.Admin || who is "nobody" or "an Admin" or "the Club's manager" or TheSocialsManager
                    ? Expected(policy, who)
                    : HttpStatusCode.NotFound;
                var answer = await AskAsync(client, operation, world.Ids);
                if (answer != expected)
                {
                    wrong.Add($"{operation} ({policy}) for {who}: {answer}, not {expected}");
                }
            }
        }

        Assert.True(wrong.Count == 0, string.Join(Environment.NewLine, wrong));
    }

    private static HttpStatusCode Expected(string policy, string who) => (policy, who) switch
    {
        (_, "nobody") => HttpStatusCode.Unauthorized,
        (_, "an Admin") => Allowed,
        (Policies.Admin, _) => HttpStatusCode.Forbidden,
        (_, "the Club's manager") => Allowed,
        (Policies.AnyManager, "another Club's manager") => Allowed,
        // Any role in the Club is standing there: a Social manager's lists the Club, and no League of it.
        (Policies.AnyManager or Policies.ClubStaff, TheLeaguesManager or AnotherLeaguesManager or RoleHolder or SocialRoleHolder
            or TheSocialsManager or AnotherSocialsManager or CoachingRoleHolder) => Allowed,
        // Nothing to hide: the route names nothing.
        (Policies.AnyManager, _) => HttpStatusCode.Forbidden,
        // A League given to them came with the role, which creates Leagues.
        (Policies.LeagueCreator, RoleHolder or TheLeaguesManager or AnotherLeaguesManager) => Allowed,
        (Policies.LeagueManager, TheLeaguesManager) => Allowed,
        // A Club's Socials are its members', and its Social managers'. A League manager gets nothing new.
        (Policies.SocialViewer, "a member" or SocialRoleHolder or TheSocialsManager or AnotherSocialsManager) => Allowed,
        (Policies.SocialCreator, SocialRoleHolder or TheSocialsManager or AnotherSocialsManager) => Allowed,
        (Policies.SocialManager, TheSocialsManager) => Allowed,
        (Policies.CoachingManager, CoachingRoleHolder) => Allowed,
        // They can see what they asked about, or they can't (ADR-0017).
        (_, "a member" or TheLeaguesManager or AnotherLeaguesManager or RoleHolder or SocialRoleHolder or TheSocialsManager
            or AnotherSocialsManager or CoachingRoleHolder) => HttpStatusCode.Forbidden,
        (Policies.LeagueManager, "a participant who left the Club") => HttpStatusCode.Forbidden,
        // A League given to them counts only with the role: without it, nothing of the Club is theirs to see.
        _ => HttpStatusCode.NotFound,
    };

    // Each has left the Club since, so it's the role alone that counts, and what was given to them with it.
    private const string TheLeaguesManager = "the League's manager";
    private const string RoleTaken = "the League's manager whose role was taken";
    private const string AnotherLeaguesManager = "another League's manager";
    private const string RoleHolder = "a League manager with no League";
    private const string SocialRoleHolder = "a Social manager with no Social";
    private const string TheSocialsManager = "the Social's manager";
    private const string AnotherSocialsManager = "another Social's manager";
    private const string CoachingRoleHolder = "a coaching manager";

    [Fact]
    public async Task What_isnt_there_answers_as_what_is_hidden_does()
    {
        var world = await WorldAsync();
        var gone = world.Ids.Keys.Where(k => k is not ("role" or "date" or "round" or "place")).ToDictionary(k => k, _ => Guid.NewGuid().ToString());
        // A week's date stays a date, and a round and a place numbers, so the route is found: what isn't there is the
        // Social it's a week of.
        gone["date"] = world.Ids["date"];
        gone["round"] = world.Ids["round"];
        gone["place"] = world.Ids["place"];
        foreach (var (operation, policy) in Operations.Where(o => o.Value is not (Anonymous or SignedIn or Policies.Admin or Policies.AnyManager)))
        {
            foreach (var who in new[] { "the Club's manager", TheLeaguesManager, RoleHolder, SocialRoleHolder, TheSocialsManager, CoachingRoleHolder, "a member", "an outsider" })
            {
                Assert.Equal((operation, who, HttpStatusCode.NotFound), (operation, who, await AskAsync(world.Callers[who], operation, gone)));
            }
        }
    }

    private static readonly int[] OneDivisionOfTwo = [2];

    private sealed record World(Dictionary<string, HttpClient> Callers, Dictionary<string, string> Ids);

    private async Task<World> WorldAsync()
    {
        var admin = await factory.AdminClientAsync();
        var clubId = await factory.AClubIdAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var courtId = await CourtOneAsync(manager, clubId);
        var elsewhereId = await NewClubAsync();
        var (player, playerId) = await MemberAsync(manager, clubId, "Access One");
        var (gone, goneId) = await MemberAsync(manager, clubId, "Access Two");

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        object UnderWay(string name) => ALeague(name: name, startDate: Iso(today), endDate: Iso(today.AddMonths(3)));
        var leagueId = await CreateLeagueAsync(manager, clubId, UnderWay("Access League"));
        foreach (var id in new[] { playerId, goneId })
        {
            (await manager.PutAsync($"/leagues/{leagueId}/participants/{id}", null)).EnsureSuccessStatusCode();
        }

        var league = (await manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!;
        (await manager.PostAsJsonAsync($"/leagues/{leagueId}/start", new
        {
            ladder = league.Teams.Select(t => t.Id),
            divisions = OneDivisionOfTwo,
            leftOut = Array.Empty<Guid>(),
            removed = Array.Empty<Guid>(),
        })).EnsureSuccessStatusCode();
        var ladder = (await player.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!;
        (await gone.DeleteAsync($"/players/{goneId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        var otherLeagueId = await CreateLeagueAsync(manager, clubId, UnderWay("Another Access League"));
        var leaguesManager = await LeftTheClubAsync(manager, clubId, "League Boss", id => manager.PutAsync($"/leagues/{leagueId}/managers/{id}", null));
        var othersManager = await LeftTheClubAsync(manager, clubId, "Other Boss", id => manager.PutAsync($"/leagues/{otherLeagueId}/managers/{id}", null));
        var roleTaken = await LeftTheClubAsync(manager, clubId, "Former Boss", id => manager.PutAsync($"/leagues/{leagueId}/managers/{id}", null));
        var roleTakenId = (await MeAsync(roleTaken)).UserId;
        (await manager.DeleteAsync($"/clubs/{clubId}/league-managers/{roleTakenId}")).EnsureSuccessStatusCode();
        var roleHolder = await LeftTheClubAsync(manager, clubId, "Role Holder", id => manager.PutAsync($"/clubs/{clubId}/league-managers/{id}", null));
        var socialRoleHolder = await LeftTheClubAsync(
            manager, clubId, "Social Holder", id => manager.PutAsync($"/clubs/{clubId}/social-managers/{id}", null));
        var coachingRoleHolder = await LeftTheClubAsync(
            manager, clubId, "Coaching Holder", id => manager.PutAsync($"/clubs/{clubId}/coaching-managers/{id}", null));
        var (socialsManager, socialId, firstDate) = await SocialManagerWhoLeftAsync(manager, clubId, courtId, "Social Boss");
        var (othersSocialManager, _, _) = await SocialManagerWhoLeftAsync(manager, clubId, courtId, "Other Social Boss");

        return new World(
            new Dictionary<string, HttpClient>
            {
                ["nobody"] = factory.CreateClient(),
                ["an Admin"] = admin,
                ["the Club's manager"] = manager,
                ["another Club's manager"] = await factory.CreateManagerClientAsync(elsewhereId),
                ["a member"] = player,
                [TheLeaguesManager] = leaguesManager,
                [AnotherLeaguesManager] = othersManager,
                [RoleTaken] = roleTaken,
                [RoleHolder] = roleHolder,
                [SocialRoleHolder] = socialRoleHolder,
                [TheSocialsManager] = socialsManager,
                [AnotherSocialsManager] = othersSocialManager,
                [CoachingRoleHolder] = coachingRoleHolder,
                ["a participant who left the Club"] = gone,
                ["an outsider"] = await factory.CreateSignedInClientAsync(),
            },
            new Dictionary<string, string>
            {
                ["clubId"] = clubId.ToString(),
                ["courtId"] = courtId.ToString(),
                ["leagueId"] = leagueId.ToString(),
                ["gameId"] = ladder.Divisions.Single().Games.Single().Id.ToString(),
                ["playerId"] = playerId.ToString(),
                ["role"] = "Admin",
                ["socialId"] = socialId.ToString(),
                ["date"] = Iso(firstDate),
                ["round"] = "1",
                ["place"] = "1",
            });
    }

    /// <summary>The role still runs it after they leave the Club.</summary>
    private async Task<(HttpClient Client, Guid SocialId, DateOnly FirstDate)> SocialManagerWhoLeftAsync(
        HttpClient manager, Guid clubId, Guid courtId, string name)
    {
        var (client, playerId) = await MemberAsync(manager, clubId, name);
        var me = (await MeAsync(client));
        (await manager.PutAsync($"/clubs/{clubId}/social-managers/{me.UserId}", null)).EnsureSuccessStatusCode();
        var created = await client.PostAsJsonAsync($"/clubs/{clubId}/socials", new
        {
            name = $"{name}'s Social",
            weekday = "Tuesday",
            startTime = "19:00",
            endTime = "21:00",
            roundMinutes = 20,
            courtIds = new[] { courtId },
            format = "FullRedraw",
            singles = "None",
        });
        created.EnsureSuccessStatusCode();
        var social = (await created.Content.ReadFromJsonAsync<CreateSocialResponse>())!;
        (await client.DeleteAsync($"/players/{playerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        return (client, social.Id, social.FirstDate);
    }

    /// <summary>What they were given to run stays theirs until it's taken (ADR-0003).</summary>
    private async Task<HttpClient> LeftTheClubAsync(HttpClient manager, Guid clubId, string name, Func<Guid, Task<HttpResponseMessage>> give)
    {
        var (client, playerId) = await MemberAsync(manager, clubId, name);
        var me = (await MeAsync(client));
        (await give(me.UserId)).EnsureSuccessStatusCode();
        (await client.DeleteAsync($"/players/{playerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        return client;
    }

    private static async Task<HttpStatusCode> AskAsync(HttpClient client, string operation, Dictionary<string, string> ids)
    {
        var parts = operation.Split(' ');
        var url = Placeholder().Replace(parts[1], match => ids.GetValueOrDefault(match.Groups[1].Value, Guid.NewGuid().ToString()));
        using var request = new HttpRequestMessage(new HttpMethod(parts[0]), url);
        request.Headers.Add(StopAfterAuthorization.Header, "1");
        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }

    private static string Path(RouteEndpoint endpoint) =>
        "/" + Constraint().Replace(endpoint.RoutePattern.RawText!, "{$1}").Trim('/');

    private static string WhoMayCall(Endpoint endpoint)
    {
        if (endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null)
        {
            return Anonymous;
        }

        var policies = endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Select(a => a.Policy).Where(p => p is not null);
        return string.Join(" and ", policies) is { Length: > 0 } named ? named : SignedIn;
    }

    [GeneratedRegex(@"\{(\w+)\}")]
    private static partial Regex Placeholder();

    [GeneratedRegex(@"\{(\w+)(?::[^}]*)?\}")]
    private static partial Regex Constraint();

    /// <summary>The status that stands for "authorization let it through": no endpoint answers it.</summary>
    private const HttpStatusCode Allowed = (HttpStatusCode)299;

    /// <summary>Stops a marked request once authorization lets it through, so the handler's own answer can't be taken for a refusal.</summary>
    private sealed class StopAfterAuthorization(IAuthorizationMiddlewareResultHandler inner) : IAuthorizationMiddlewareResultHandler
    {
        public const string Header = "X-Stop-After-Authorization";

        public Task HandleAsync(RequestDelegate next, HttpContext context, AuthorizationPolicy policy, PolicyAuthorizationResult authorizeResult)
        {
            if (!authorizeResult.Succeeded || !context.Request.Headers.ContainsKey(Header))
            {
                return inner.HandleAsync(next, context, policy, authorizeResult);
            }

            context.Response.StatusCode = (int)Allowed;
            return Task.CompletedTask;
        }
    }

    public sealed class Factory : AuthTestFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IAuthorizationMiddlewareResultHandler>();
                services.AddSingleton<IAuthorizationMiddlewareResultHandler>(
                    new StopAfterAuthorization(new HidingAuthorizationResultHandler()));
            });
        }
    }
}
