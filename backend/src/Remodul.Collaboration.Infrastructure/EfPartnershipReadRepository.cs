using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;
using Remodul.Iam.Application.Ports;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfPartnershipReadRepository(
    DbContext dbContext,
    IIamAccountReadPort accountReadPort) : IPartnershipReadRepository
{
    private readonly DbContext _dbContext = dbContext;
    private readonly IIamAccountReadPort _accountReadPort = accountReadPort;

    public async Task<IReadOnlyList<AdminPartnershipReadModel>> ListForAdmin(CancellationToken cancellationToken)
    {
        var rows = await _dbContext.Set<PartnershipEntity>()
            .AsNoTracking()
            .OrderBy(x => x.ClientAccountId)
            .ThenBy(x => x.ContractorAccountId)
            .Select(x => new
            {
                PartnershipId = x.Id,
                x.ClientAccountId,
                x.ContractorAccountId,
                x.IsArchived,
            })
            .ToListAsync(cancellationToken);

        var names = await ResolveCompanyNames(rows.SelectMany(x => new[] { x.ClientAccountId, x.ContractorAccountId }), cancellationToken);

        return rows
            .Select(x => new AdminPartnershipReadModel(
                PartnershipId: x.PartnershipId,
                ClientAccountId: x.ClientAccountId,
                ContractorAccountId: x.ContractorAccountId,
                IsArchived: x.IsArchived,
                ClientCompanyName: names.TryGetValue(x.ClientAccountId, out var clientName) ? clientName : string.Empty,
                ContractorCompanyName: names.TryGetValue(x.ContractorAccountId, out var contractorName) ? contractorName : string.Empty))
            .ToList();
    }

    public async Task<IReadOnlyList<ClientPartnershipReadModel>> ListForClient(Guid clientAccountId, CancellationToken cancellationToken)
    {
        var rows = await (
            from partnership in _dbContext.Set<PartnershipEntity>().AsNoTracking()
            where partnership.ClientAccountId == clientAccountId
            join contract in _dbContext.Set<ContractEntity>().AsNoTracking()
                on partnership.Id equals contract.PartnershipId into contractGroup
            from contract in contractGroup.DefaultIfEmpty()
            orderby partnership.ContractorAccountId
            select new
            {
                PartnershipId = partnership.Id,
                partnership.ContractorAccountId,
                partnership.IsArchived,
                ContractId = contract == null ? (Guid?)null : contract.Id,
                ContractStatus = contract == null ? null : (int?)contract.Status,
                PendingAcceptanceByRole = contract == null ? null : (int?)contract.PendingAcceptanceByRole,
            })
            .ToListAsync(cancellationToken);

        var names = await ResolveCompanyNames(rows.Select(x => x.ContractorAccountId), cancellationToken);

        return rows.Select(x => new ClientPartnershipReadModel(
            PartnershipId: x.PartnershipId,
            ContractorAccountId: x.ContractorAccountId,
            ContractorCompanyName: names.TryGetValue(x.ContractorAccountId, out var contractorName) ? contractorName : string.Empty,
            IsArchived: x.IsArchived,
            Contract: ToContractSlot(x.ContractId, x.ContractStatus, x.PendingAcceptanceByRole)))
            .ToList();
    }

    public async Task<IReadOnlyList<ContractorPartnershipReadModel>> ListForContractor(Guid contractorAccountId, CancellationToken cancellationToken)
    {
        var rows = await (
            from partnership in _dbContext.Set<PartnershipEntity>().AsNoTracking()
            where partnership.ContractorAccountId == contractorAccountId
            join contract in _dbContext.Set<ContractEntity>().AsNoTracking()
                on partnership.Id equals contract.PartnershipId into contractGroup
            from contract in contractGroup.DefaultIfEmpty()
            orderby partnership.ClientAccountId
            select new
            {
                PartnershipId = partnership.Id,
                partnership.ClientAccountId,
                partnership.IsArchived,
                ContractId = contract == null ? (Guid?)null : contract.Id,
                ContractStatus = contract == null ? null : (int?)contract.Status,
                PendingAcceptanceByRole = contract == null ? null : (int?)contract.PendingAcceptanceByRole,
            })
            .ToListAsync(cancellationToken);

        var names = await ResolveCompanyNames(rows.Select(x => x.ClientAccountId), cancellationToken);

        return rows.Select(x => new ContractorPartnershipReadModel(
            PartnershipId: x.PartnershipId,
            ClientAccountId: x.ClientAccountId,
            ClientCompanyName: names.TryGetValue(x.ClientAccountId, out var clientName) ? clientName : string.Empty,
            IsArchived: x.IsArchived,
            Contract: ToContractSlot(x.ContractId, x.ContractStatus, x.PendingAcceptanceByRole)))
            .ToList();
    }

    private async Task<IReadOnlyDictionary<Guid, string>> ResolveCompanyNames(
        IEnumerable<Guid> accountIds,
        CancellationToken cancellationToken)
    {
        var ids = accountIds.Distinct().ToArray();
        if (ids.Length == 0)
            return new Dictionary<Guid, string>();

        return await _accountReadPort.GetCompanyNamesByIds(ids, cancellationToken);
    }

    private static PartnershipContractSlot? ToContractSlot(Guid? contractId, int? contractStatus, int? pendingAcceptanceByRole)
    {
        if (!contractId.HasValue || !contractStatus.HasValue || !pendingAcceptanceByRole.HasValue)
            return null;

        return new PartnershipContractSlot(
            ContractId: contractId.Value,
            Status: (ContractStatus)contractStatus.Value,
            PendingAcceptanceByRole: (PartyRole)pendingAcceptanceByRole.Value);
    }
}
