using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Options;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>The Auth section is checked when the host starts: a setting that can't work stops it, by name.</summary>
public class AuthConfigurationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void With_the_settings_the_app_ships_the_host_starts()
    {
        Assert.NotNull(factory.Services);
    }

    [Theory]
    [InlineData("VerifyUrlBase", "")]
    [InlineData("VerifyUrlBase", "/auth/verify")]
    [InlineData("VerifyUrlBase", "example.org/auth/verify")]
    [InlineData("MagicLinkLifetimeMinutes", "0")]
    [InlineData("SessionLifetimeDays", "-1")]
    [InlineData("MagicLinkRequestsPerClientPerMinute", "0")]
    [InlineData("MagicLinkRequestsPerMinute", "0")]
    [InlineData("MaxLiveMagicLinksPerAddressAndClient", "0")]
    [InlineData("MaxLiveMagicLinksPerAddress", "0")]
    public void A_setting_that_cant_work_stops_the_host_starting_and_is_named(string setting, string value)
    {
        using var misconfigured = factory.WithWebHostBuilder(builder => builder.UseSetting($"Auth:{setting}", value));

        var error = Assert.Throws<OptionsValidationException>(() => misconfigured.Services);
        Assert.Contains($"Auth__{setting}", error.Message, StringComparison.Ordinal);
    }
}
