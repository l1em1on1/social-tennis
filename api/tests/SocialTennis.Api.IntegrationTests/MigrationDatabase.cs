using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A database of its own on the test server, for a migration test to take up and down: the shared one is only
/// ever at the latest. Dropped when disposed.
/// </summary>
public sealed class MigrationDatabase : IAsyncDisposable
{
    private readonly string server;
    private readonly string name;

    private MigrationDatabase(TennisDbContext db, string server, string name)
    {
        Db = db;
        this.server = server;
        this.name = name;
    }

    /// <summary>Empty: not even migrated.</summary>
    public TennisDbContext Db { get; }

    public static async Task<MigrationDatabase> CreateAsync(AuthTestFactory factory)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var shared = scope.ServiceProvider.GetRequiredService<TennisDbContext>().Database.GetConnectionString();
        var name = $"tennis_test_migration_{Guid.NewGuid():N}";
        var own = new NpgsqlConnectionStringBuilder(shared) { Database = name, Pooling = false }.ConnectionString;
        var server = new NpgsqlConnectionStringBuilder(shared) { Database = "postgres", Pooling = false }.ConnectionString;
        var options = new DbContextOptionsBuilder<TennisDbContext>().UseNpgsql(own).Options;
        return new MigrationDatabase(new TennisDbContext(options), server, name);
    }

    public async ValueTask DisposeAsync()
    {
        await Db.DisposeAsync();
        NpgsqlConnection.ClearAllPools();
        await using var connection = new NpgsqlConnection(server);
        await connection.OpenAsync();
        await using var drop = new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{name}\" WITH (FORCE)", connection);
        await drop.ExecuteNonQueryAsync();
    }
}
