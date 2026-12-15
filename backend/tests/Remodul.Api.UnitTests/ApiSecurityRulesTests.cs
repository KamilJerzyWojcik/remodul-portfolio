using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.FileProviders;

namespace Remodul.Api.UnitTests;

public sealed class ApiSecurityRulesTests
{
    [Fact]
    public void Non_production_environment_skips_validation()
    {
        var environment = new FakeEnvironment("Development");

        ApiSecurityRules.ValidateSecurityConfiguration(environment, allowUnsafeDefaultsInProduction: false, allowedHosts: null);
    }

    [Fact]
    public void Production_environment_can_allow_unsafe_defaults_with_explicit_flag()
    {
        var environment = new FakeEnvironment("Production");

        ApiSecurityRules.ValidateSecurityConfiguration(environment, allowUnsafeDefaultsInProduction: true, allowedHosts: null);
    }

    [Fact]
    public void Production_environment_accepts_safe_configuration_without_jwt_secret()
    {
        var environment = new FakeEnvironment("Production");

        ApiSecurityRules.ValidateSecurityConfiguration(environment, allowUnsafeDefaultsInProduction: false, allowedHosts: "api.remodul.test");
    }

    [Fact]
    public void Production_environment_rejects_localhost_only_allowed_hosts()
    {
        var environment = new FakeEnvironment("Production");

        var exception = Assert.Throws<InvalidOperationException>(() =>
            ApiSecurityRules.ValidateSecurityConfiguration(
                environment,
                allowUnsafeDefaultsInProduction: false,
                allowedHosts: "localhost;127.0.0.1;[::1];api;frontend;host.docker.internal"));

        Assert.Contains("AllowedHosts", exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Production_environment_rejects_wildcard_allowed_hosts_even_when_mixed_with_public_host()
    {
        var environment = new FakeEnvironment("Production");

        var exception = Assert.Throws<InvalidOperationException>(() =>
            ApiSecurityRules.ValidateSecurityConfiguration(
                environment,
                allowUnsafeDefaultsInProduction: false,
                allowedHosts: "*;example-api-000000000000.europe-central2.run.app"));

        Assert.Contains("AllowedHosts", exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Production_environment_rejects_subdomain_wildcard_allowed_hosts()
    {
        var environment = new FakeEnvironment("Production");

        var exception = Assert.Throws<InvalidOperationException>(() =>
            ApiSecurityRules.ValidateSecurityConfiguration(
                environment,
                allowUnsafeDefaultsInProduction: false,
                allowedHosts: "*.example.com;example-api-000000000000.europe-central2.run.app"));

        Assert.Contains("AllowedHosts", exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Production_environment_accepts_safe_configuration()
    {
        var environment = new FakeEnvironment("Production");

        ApiSecurityRules.ValidateSecurityConfiguration(environment, allowUnsafeDefaultsInProduction: false, allowedHosts: "api.remodul.test");
    }

    [Fact]
    public void Production_environment_accepts_mixed_public_and_local_allowed_hosts()
    {
        var environment = new FakeEnvironment("Production");

        ApiSecurityRules.ValidateSecurityConfiguration(
            environment,
            allowUnsafeDefaultsInProduction: false,
            allowedHosts: "example-api-000000000000.europe-central2.run.app;localhost");
    }

    private sealed class FakeEnvironment(string environmentName) : IWebHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "Remodul.Api.UnitTests";
        public string WebRootPath { get; set; } = string.Empty;
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

