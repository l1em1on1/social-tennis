using Microsoft.AspNetCore.Hosting;
using Npgsql;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The test app on a database of its own, for tests that run a job: a job works on every row there is, and the other
/// tests share one database. The app makes it when it starts, and it's dropped when the tests are done.
/// </summary>
public class OwnDatabaseTestFactory : AuthTestFactory
{
    private readonly NpgsqlConnectionStringBuilder connection =
        new(Environment.GetEnvironmentVariable("ConnectionStrings__Default")) { Database = $"tennis_test_{Guid.NewGuid():N}" };

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("ConnectionStrings:Default", connection.ConnectionString);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (!disposing)
        {
            return;
        }

        var server = new NpgsqlConnectionStringBuilder(connection.ConnectionString) { Database = "postgres" };
        using var postgres = NpgsqlDataSource.Create(server.ConnectionString);
        using var drop = postgres.CreateCommand($"DROP DATABASE IF EXISTS {connection.Database} WITH (FORCE)");
        drop.ExecuteNonQuery();
    }
}
