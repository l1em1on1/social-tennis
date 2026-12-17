using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A request naming a Player the caller doesn't hold is refused before it takes a lock: it is answered while another
/// transaction holds the lock it would take, instead of waiting for it.
/// </summary>
public class RefusedBeforeLockingTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    /// <summary>Someone else's Player, and the email its holder signed in with.</summary>
    private async Task<(Guid PlayerId, string Email)> SomeoneElsesPlayerAsync()
    {
        var email = $"holder-{Guid.NewGuid():N}@example.test";
        using var holder = await factory.CreateSignedInClientAsync(email);
        var created = await holder.PostAsJsonAsync("/players", new { name = "Sam" });
        return ((await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id, email);
    }

    /// <summary>The answer to <paramref name="request"/>, which must come while <paramref name="take"/>'s lock is held.</summary>
    private async Task<HttpResponseMessage> WhileLockedAsync(Func<TennisDbContext, Task> take, Func<Task<HttpResponseMessage>> request)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var holding = await db.Database.BeginTransactionAsync();
        await take(db);
        return await request().WaitAsync(TimeSpan.FromSeconds(10));
    }

    [Fact]
    public async Task Setting_another_Users_Players_default_times_waits_for_no_lock()
    {
        var (playerId, _) = await SomeoneElsesPlayerAsync();
        using var outsider = await factory.CreateSignedInClientAsync();

        var response = await WhileLockedAsync(
            db => AdvisoryLocks.TakeAsync(db, AdvisoryLock.DefaultTimes, playerId, CancellationToken.None),
            () => outsider.PutAsJsonAsync($"/players/{playerId}/default-times", new { days = Array.Empty<object>() }));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Replying_for_another_Users_Player_waits_for_no_lock()
    {
        var (playerId, email) = await SomeoneElsesPlayerAsync();
        using var outsider = await factory.CreateSignedInClientAsync();

        var response = await WhileLockedAsync(
            db => AdvisoryLocks.TakeAsync(db, AdvisoryLock.Admission, email, CancellationToken.None),
            () => outsider.PutAsJsonAsync($"/socials/{Guid.NewGuid()}/sessions/2027-01-04/replies/{playerId}", new { answer = "In" }));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Asking_to_join_a_League_for_another_Users_Player_waits_for_no_lock()
    {
        var (playerId, email) = await SomeoneElsesPlayerAsync();
        using var outsider = await factory.CreateSignedInClientAsync();

        var response = await WhileLockedAsync(
            db => AdvisoryLocks.TakeAsync(db, AdvisoryLock.Admission, email, CancellationToken.None),
            () => outsider.PostAsJsonAsync($"/leagues/{Guid.NewGuid()}/join-requests/{playerId}", new { }));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
