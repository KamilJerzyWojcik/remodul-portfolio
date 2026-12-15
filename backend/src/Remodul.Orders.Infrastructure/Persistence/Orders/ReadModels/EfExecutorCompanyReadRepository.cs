using Remodul.Collaboration.Application.Ports;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfExecutorCompanyReadRepository(
    IOrdersPartnershipReadPort partnerships,
    IIamAccountReadPort iamAccountReadPort) : IExecutorCompanyReadRepository
{
    public async Task<IReadOnlyList<ExecutorCompanyReadModel>> ListActiveForClientTenant(Guid tenantAccountId, CancellationToken ct)
    {
        var contractorAccountIds = (await partnerships.ListActiveContractsForClient(tenantAccountId, ct))
            .Select(x => x.ContractorAccountId)
            .Distinct()
            .ToArray();
        if (contractorAccountIds.Length == 0)
            return [];

        var companyNamesById = await iamAccountReadPort.GetCompanyNamesByIds(contractorAccountIds, ct);

        return companyNamesById
            .Select(x => new ExecutorCompanyReadModel(x.Key, x.Value))
            .OrderBy(x => x.CompanyName, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }
}
