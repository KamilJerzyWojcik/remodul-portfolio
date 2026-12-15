using Remodul.Iam.Application.Auth;
using Remodul.Iam.Domain;
using Remodul.Orders.Application.Ports;

namespace Remodul.Iam.UnitTests;

public sealed class ResolveAuthContextTests
{
    [Fact]
    public async Task Returns_default_orders_role_when_actor_profile_is_missing()
    {
        var accountId = Guid.NewGuid();
        var actorProfiles = new FakeOrdersActorProfileReadPort(null);
        var useCase = new ResolveAuthContext(actorProfiles);

        var result = await useCase.Handle(
            new ResolveAuthContextCommand(accountId, "Client", "Firma X", AccountKind.TenantOwner),
            CancellationToken.None);

        Assert.Equal(accountId, result.AccountId);
        Assert.Equal("Client", result.Role);
        Assert.Equal("Client", result.TenantRole);
        Assert.Equal(AccountKind.TenantOwner, result.AccountKind);
        Assert.Equal("Klient", result.OrdersRole);
        Assert.Equal(accountId, result.TenantAccountId);
    }

    [Fact]
    public async Task Uses_owner_orders_profile_when_available()
    {
        var accountId = Guid.NewGuid();
        var tenantAccountId = Guid.NewGuid();
        var actorProfiles = new FakeOrdersActorProfileReadPort(
            new OrdersActorProfileReadModel(accountId, "Koordynator", tenantAccountId, "Kamil Koordynator"));
        var useCase = new ResolveAuthContext(actorProfiles);

        var result = await useCase.Handle(
            new ResolveAuthContextCommand(accountId, "Contractor", "Firma Y", AccountKind.OrdersActor),
            CancellationToken.None);

        Assert.Equal(AccountKind.OrdersActor, result.AccountKind);
        Assert.Equal("Koordynator", result.OrdersRole);
        Assert.Equal(tenantAccountId, result.TenantAccountId);
        Assert.Equal("Kamil Koordynator", result.DisplayName);
    }

    [Fact]
    public async Task Orders_actor_without_active_profile_does_not_flatten_to_tenant_owner_role()
    {
        var accountId = Guid.NewGuid();
        var actorProfiles = new FakeOrdersActorProfileReadPort(null);
        var useCase = new ResolveAuthContext(actorProfiles);

        var result = await useCase.Handle(
            new ResolveAuthContextCommand(accountId, "Contractor", "Firma Z", AccountKind.OrdersActor),
            CancellationToken.None);

        Assert.Equal(AccountKind.OrdersActor, result.AccountKind);
        Assert.Null(result.OrdersRole);
        Assert.Equal(accountId, result.TenantAccountId);
    }

    private sealed class FakeOrdersActorProfileReadPort(OrdersActorProfileReadModel? profile) : IOrdersActorProfileReadPort
    {
        private readonly OrdersActorProfileReadModel? _profile = profile;

        public Task<OrdersActorProfileReadModel?> GetActiveByAccountId(Guid accountId, CancellationToken cancellationToken)
            => Task.FromResult(_profile);
    }
}
