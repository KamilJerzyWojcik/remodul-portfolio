namespace Remodul.Collaboration.Application.Ports;

public interface IOrdersPartnershipReadPort
{
    Task<IReadOnlyList<Guid>> ListActiveContractorAccountIdsForClient(Guid clientAccountId, CancellationToken cancellationToken);
    Task<IReadOnlyList<OrdersActiveContractReadModel>> ListActiveContractsForClient(Guid clientAccountId, CancellationToken cancellationToken);
    Task<bool> HasActivePartnership(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken);
    Task<bool> HasActiveContract(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken);
    Task<OrdersActiveContractReadModel?> GetActiveContract(Guid clientAccountId, Guid contractorAccountId, CancellationToken cancellationToken);
}

public sealed record OrdersActiveContractReadModel(Guid ContractorAccountId, int LeadTimeDays);
