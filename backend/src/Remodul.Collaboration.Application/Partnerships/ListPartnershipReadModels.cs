using Remodul.Collaboration.Application.Ports;

namespace Remodul.Collaboration.Application.Partnerships;

public sealed class ListAdminPartnerships(IPartnershipReadRepository readRepository)
{
    private readonly IPartnershipReadRepository _readRepository = readRepository;

    public Task<IReadOnlyList<AdminPartnershipReadModel>> Handle(CancellationToken cancellationToken)
        => _readRepository.ListForAdmin(cancellationToken);
}

public sealed class ListClientPartnerships(IPartnershipReadRepository readRepository)
{
    private readonly IPartnershipReadRepository _readRepository = readRepository;

    public Task<IReadOnlyList<ClientPartnershipReadModel>> Handle(Guid clientAccountId, CancellationToken cancellationToken)
        => _readRepository.ListForClient(clientAccountId, cancellationToken);
}

public sealed class ListContractorPartnerships(IPartnershipReadRepository readRepository)
{
    private readonly IPartnershipReadRepository _readRepository = readRepository;

    public Task<IReadOnlyList<ContractorPartnershipReadModel>> Handle(Guid contractorAccountId, CancellationToken cancellationToken)
        => _readRepository.ListForContractor(contractorAccountId, cancellationToken);
}
