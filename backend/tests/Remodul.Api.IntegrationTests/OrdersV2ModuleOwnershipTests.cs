using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Remodul.Api.Infrastructure.Persistence;
using Remodul.Orders.Application.Ports;

namespace Remodul.Api.IntegrationTests;

public sealed class OrdersV2ModuleOwnershipTests(PostgresDatabaseFixture fixture) : IClassFixture<PostgresDatabaseFixture>
{
    private readonly PostgresDatabaseFixture _fixture = fixture;

    [Fact]
    public async Task Orders_ports_are_resolved_from_orders_infrastructure_assembly()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();

        var servicesToValidate = new object[]
        {
            scope.ServiceProvider.GetRequiredService<IOrderCommandStore>(),
            scope.ServiceProvider.GetRequiredService<IOrderReadModelQuery>(),
            scope.ServiceProvider.GetRequiredService<IOrdersCoreAuthorizationService>(),
            scope.ServiceProvider.GetRequiredService<IOrdersCoreHistoryRepository>(),
            scope.ServiceProvider.GetRequiredService<IOrdersPlanningQueryPort>(),
            scope.ServiceProvider.GetRequiredService<IOrdersActorsQueryPort>(),
            scope.ServiceProvider.GetRequiredService<IOrdersActorsCommandPort>(),
            scope.ServiceProvider.GetRequiredService<IOrdersWorkforceQueryPort>(),
            scope.ServiceProvider.GetRequiredService<IOrdersWorkforceCommandPort>(),
            scope.ServiceProvider.GetRequiredService<IWorkDocumentationQueryPort>(),
            scope.ServiceProvider.GetRequiredService<IWorkDocumentationCommandPort>(),
            scope.ServiceProvider.GetRequiredService<ITechnicalDocumentsQueryPort>(),
            scope.ServiceProvider.GetRequiredService<ITechnicalDocumentsCommandPort>(),
            scope.ServiceProvider.GetRequiredService<IOrdersActorProfileReadPort>(),
            scope.ServiceProvider.GetRequiredService<IExecutorCompanyReadRepository>(),
            scope.ServiceProvider.GetRequiredService<IOrderDateAvailabilityAccessRepository>(),
        };

        foreach (var service in servicesToValidate)
            Assert.Equal("Remodul.Orders.Infrastructure", service.GetType().Assembly.GetName().Name);
    }

    [Fact]
    public async Task Orders_entity_types_in_model_are_owned_by_orders_infrastructure_assembly()
    {
        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RemodulDbContext>();
        await db.Database.OpenConnectionAsync();

        var orderTables = new[]
        {
            ("orders", "actor_profiles"),
            ("orders", "orders"),
            ("orders", "exception_decisions"),
            ("orders", "subcontractors"),
            ("orders", "workers"),
            ("orders", "subcontractor_assignments"),
            ("orders", "foreman_workflow_states"),
            ("orders", "history"),
        };

        foreach (var (schema, table) in orderTables)
        {
            var entityType = db.Model.GetEntityTypes().SingleOrDefault(
                x => string.Equals(x.GetSchema(), schema, StringComparison.Ordinal)
                     && string.Equals(x.GetTableName(), table, StringComparison.Ordinal));

            Assert.NotNull(entityType);
            Assert.NotNull(entityType!.ClrType);
            Assert.Equal("Remodul.Orders.Infrastructure", entityType.ClrType.Assembly.GetName().Name);
        }
    }
}
