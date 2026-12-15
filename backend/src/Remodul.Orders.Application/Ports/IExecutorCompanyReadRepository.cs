namespace Remodul.Orders.Application.Ports;

public interface IExecutorCompanyReadRepository
{
    Task<IReadOnlyList<ExecutorCompanyReadModel>> ListActiveForClientTenant(Guid tenantAccountId, CancellationToken ct);
}

public sealed record ExecutorCompanyReadModel(Guid AccountId, string CompanyName);
