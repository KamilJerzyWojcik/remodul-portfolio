namespace Remodul.Orders.Application.Ports;

public interface IOrderDateAvailabilityAccessRepository
{
    Task<bool> HasActivePartnership(Guid clientTenantAccountId, Guid executorCompanyId, CancellationToken ct);
    Task<OrderDateAvailabilityContractRulesReadModel?> GetActiveContractRules(Guid clientTenantAccountId, Guid executorCompanyId, CancellationToken ct);
}

public sealed record OrderDateAvailabilityContractRulesReadModel(int LeadTimeDays);
