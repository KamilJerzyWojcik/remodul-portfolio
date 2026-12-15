namespace Remodul.Collaboration.Application.TestSupport;

public interface ICollaborationTestSeedPort
{
    Task<CollaborationTestSeedFailure?> Seed(
        CollaborationTestSeedRequest request,
        CancellationToken cancellationToken);
}

public sealed record CollaborationTestSeedRequest(
    IReadOnlyList<CollaborationTestPartnershipSeed> Partnerships,
    IReadOnlyList<CollaborationTestContractSeed> Contracts);

public sealed record CollaborationTestPartnershipSeed(
    string? Id,
    Guid ClientAccountId,
    string ClientRole,
    Guid ContractorAccountId,
    string ContractorRole,
    bool IsArchived);

public sealed record CollaborationTestContractSeed(
    string? Id,
    string PartnershipId,
    int TemplateDayOfWeek,
    string ArrivalFrom,
    string ArrivalTo,
    int LeadTimeDays,
    int CancellationFreeDays,
    bool DeviationsRequireJustification);

public sealed record CollaborationTestSeedFailure(string Code, string? Field = null, string? Message = null);
