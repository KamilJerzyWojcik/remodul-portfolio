using Remodul.Collaboration.Application.Ports;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderDateAvailabilityAccessRepository(IOrdersPartnershipReadPort partnerships) : IOrderDateAvailabilityAccessRepository
{
    public Task<bool> HasActivePartnership(Guid clientTenantAccountId, Guid executorCompanyId, CancellationToken ct)
        => partnerships.HasActivePartnership(clientTenantAccountId, executorCompanyId, ct);

    public async Task<OrderDateAvailabilityContractRulesReadModel?> GetActiveContractRules(Guid clientTenantAccountId, Guid executorCompanyId, CancellationToken ct)
    {
        var activeContract = await partnerships.GetActiveContract(clientTenantAccountId, executorCompanyId, ct);
        return activeContract is null
            ? null
            : new OrderDateAvailabilityContractRulesReadModel(activeContract.LeadTimeDays);
    }
}
