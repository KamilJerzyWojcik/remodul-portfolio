using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Application.Ports;

public sealed record PartnershipContractSlot(Guid ContractId, ContractStatus Status, PartyRole PendingAcceptanceByRole);

public sealed record AdminPartnershipReadModel(
    Guid PartnershipId,
    Guid ClientAccountId,
    Guid ContractorAccountId,
    bool IsArchived,
    string ClientCompanyName,
    string ContractorCompanyName);

public sealed record ClientPartnershipReadModel(
    Guid PartnershipId,
    Guid ContractorAccountId,
    string ContractorCompanyName,
    bool IsArchived,
    PartnershipContractSlot? Contract);

public sealed record ContractorPartnershipReadModel(
    Guid PartnershipId,
    Guid ClientAccountId,
    string ClientCompanyName,
    bool IsArchived,
    PartnershipContractSlot? Contract);

public interface IPartnershipReadRepository
{
    Task<IReadOnlyList<AdminPartnershipReadModel>> ListForAdmin(CancellationToken cancellationToken);
    Task<IReadOnlyList<ClientPartnershipReadModel>> ListForClient(Guid clientAccountId, CancellationToken cancellationToken);
    Task<IReadOnlyList<ContractorPartnershipReadModel>> ListForContractor(Guid contractorAccountId, CancellationToken cancellationToken);
}
