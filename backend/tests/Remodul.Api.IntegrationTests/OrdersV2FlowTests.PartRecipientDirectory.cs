using Microsoft.Extensions.DependencyInjection;
using Remodul.Orders.Application.Ports;

namespace Remodul.Api.IntegrationTests;

// WS2 — IOrderRecipientDirectory to wspólne źródło prawdy dla ról, których reguły audiencji są
// identyczne między realtime (EfOrderAudienceResolver) a push (OrderActionPushNotifier): Partner,
// Koordynator, predykat aktywnego Magazyniera. Test pilnuje, że delegacja działa i że filtry
// aktywności/najemcy nie znikły przy ekstrakcji.
public sealed partial class OrdersV2FlowTests
{
    [Fact]
    public async Task Recipient_directory_resolves_partner_and_coordinator_for_seeded_order()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var partnerAccountId = await ReadAccountIdForLogin(seeded.PartnerLogin);
        var coordinatorAccountId = await ReadAccountIdForLogin(seeded.CoordinatorLogin);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var directory = scope.ServiceProvider.GetRequiredService<IOrderRecipientDirectory>();

        var partners = await directory.ResolvePartnerAccountIds(partnerAccountId, seeded.ClientTenantId, CancellationToken.None);
        var coordinators = await directory.ResolveCoordinatorAccountIds(seeded.ContractorTenantId, CancellationToken.None);

        Assert.Equal([partnerAccountId], partners);
        Assert.Contains(coordinatorAccountId, coordinators);
    }

    [Fact]
    public async Task Recipient_directory_enforces_tenant_and_role_filters()
    {
        await ResetTestState();
        var seeded = await SeedOrdersV2Fixture();

        var partnerAccountId = await ReadAccountIdForLogin(seeded.PartnerLogin);

        await using var scope = _fixture.Factory.Services.CreateAsyncScope();
        var directory = scope.ServiceProvider.GetRequiredService<IOrderRecipientDirectory>();

        // Wrong tenant: partner of the client tenant is not resolved against the contractor tenant.
        Assert.Empty(await directory.ResolvePartnerAccountIds(partnerAccountId, seeded.ContractorTenantId, CancellationToken.None));
        // Empty partner id short-circuits to no recipients.
        Assert.Empty(await directory.ResolvePartnerAccountIds(Guid.Empty, seeded.ClientTenantId, CancellationToken.None));
        // Cross-role guard: a partner account is not an active warehouseman.
        Assert.False(await directory.IsActiveWarehouseman(partnerAccountId, seeded.ClientTenantId, CancellationToken.None));
        // Unknown account is never an active warehouseman.
        Assert.False(await directory.IsActiveWarehouseman(Guid.NewGuid(), seeded.ClientTenantId, CancellationToken.None));
    }
}
