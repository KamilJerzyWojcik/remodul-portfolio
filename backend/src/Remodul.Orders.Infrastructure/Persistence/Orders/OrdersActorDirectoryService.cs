using Remodul.Collaboration.Application.Ports;
using Remodul.Iam.Application.Ports;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersActorDirectoryService(
    IIamAccountContextReadPort iamAccountContextReadPort,
    IIamAccountReadPort iamAccountReadPort,
    IOrdersPartnershipReadPort ordersPartnershipReadPort)
{
    private readonly IIamAccountContextReadPort _iamAccountContextReadPort = iamAccountContextReadPort;
    private readonly IIamAccountReadPort _iamAccountReadPort = iamAccountReadPort;
    private readonly IOrdersPartnershipReadPort _ordersPartnershipReadPort = ordersPartnershipReadPort;

    public async Task<OrdersActorDirectoryEntry?> ResolveActor(Guid accountId, CancellationToken ct)
    {
        var context = await _iamAccountContextReadPort.GetById(accountId, ct);
        if (context is null)
            return null;

        var names = await _iamAccountReadPort.GetCompanyNamesByIds([context.AccountId], ct);
        names.TryGetValue(context.AccountId, out var companyName);
        return new OrdersActorDirectoryEntry(
            context.AccountId,
            context.Role,
            context.IsActive,
            companyName);
    }

    public async Task<IReadOnlyList<OrdersActorDirectoryEntry>> ListActiveClientContractors(Guid clientAccountId, CancellationToken ct)
    {
        var contractorIds = await _ordersPartnershipReadPort.ListActiveContractorAccountIdsForClient(clientAccountId, ct);
        if (contractorIds.Count == 0)
            return [];

        var names = await _iamAccountReadPort.GetCompanyNamesByIds(contractorIds, ct);
        return contractorIds
            .Select(contractorId => new OrdersActorDirectoryEntry(
                contractorId,
                Role: "Contractor",
                IsActive: true,
                CompanyName: names.TryGetValue(contractorId, out var companyName) ? companyName : null))
            .ToList();
    }

    public Task<bool> HasActivePartnership(Guid clientAccountId, Guid contractorAccountId, CancellationToken ct)
        => _ordersPartnershipReadPort.HasActivePartnership(clientAccountId, contractorAccountId, ct);
}

public sealed record OrdersActorDirectoryEntry(
    Guid AccountId,
    string Role,
    bool IsActive,
    string? CompanyName);
