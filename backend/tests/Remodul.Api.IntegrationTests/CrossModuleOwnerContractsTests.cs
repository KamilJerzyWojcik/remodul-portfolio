using Microsoft.Extensions.DependencyInjection;
using Remodul.Directories.Application.Ports;
using Remodul.Iam.Application.Ports;

namespace Remodul.Api.IntegrationTests;

public sealed class CrossModuleOwnerContractsTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Owner_contracts_are_resolved_from_owner_modules()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();

        var iamReadPort = scope.ServiceProvider.GetRequiredService<IIamAccountReadPort>();
        var iamBrandingPort = scope.ServiceProvider.GetRequiredService<IIamContractorBrandingReadPort>();
        var iamProvisioningPort = scope.ServiceProvider.GetRequiredService<IOrdersAccountProvisioningPort>();
        var directoriesCapacityPort = scope.ServiceProvider.GetRequiredService<IDirectoriesCapacityReadPort>();

        Assert.Equal("Remodul.Iam.Infrastructure", iamReadPort.GetType().Assembly.GetName().Name);
        Assert.Equal("Remodul.Iam.Infrastructure", iamBrandingPort.GetType().Assembly.GetName().Name);
        Assert.Equal("Remodul.Iam.Application", iamProvisioningPort.GetType().Assembly.GetName().Name);
        Assert.Equal("Remodul.Directories.Infrastructure", directoriesCapacityPort.GetType().Assembly.GetName().Name);
    }
}
