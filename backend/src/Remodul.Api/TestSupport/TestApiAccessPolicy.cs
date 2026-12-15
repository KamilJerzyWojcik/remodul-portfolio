namespace Remodul.Api.TestSupport;

internal static class TestApiAccessPolicy
{
    public static bool IsEnabled(IConfiguration config, IHostEnvironment env)
    {
        var isAutomaticTestEnvironment = env.IsEnvironment("Test") || env.IsEnvironment("E2E");
        var enableTestApi = config.GetValue<bool?>("Security:EnableTestApi") ?? isAutomaticTestEnvironment;
        return enableTestApi && (isAutomaticTestEnvironment || env.IsDevelopment());
    }
}
