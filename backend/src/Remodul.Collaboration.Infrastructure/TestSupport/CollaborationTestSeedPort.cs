using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.TestSupport;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Infrastructure.TestSupport;

public sealed class CollaborationTestSeedPort(DbContext dbContext) : ICollaborationTestSeedPort
{
    public async Task<CollaborationTestSeedFailure?> Seed(
        CollaborationTestSeedRequest request,
        CancellationToken cancellationToken)
    {
        var partnerships = new List<PartnershipSeedRow>();
        var contracts = new List<ContractSeedRow>();

        foreach (var partnership in request.Partnerships)
        {
            if (!HasRole(partnership.ClientRole, "Client"))
                return new CollaborationTestSeedFailure("INVALID_PARTNERSHIP_CLIENT_ROLE");

            if (!HasRole(partnership.ContractorRole, "Contractor"))
                return new CollaborationTestSeedFailure("INVALID_PARTNERSHIP_CONTRACTOR_ROLE");

            Guid partnershipId;
            if (string.IsNullOrWhiteSpace(partnership.Id))
            {
                partnershipId = Guid.NewGuid();
            }
            else if (!Guid.TryParse(partnership.Id, out partnershipId))
            {
                return new CollaborationTestSeedFailure("INVALID_PARTNERSHIP_ID");
            }

            partnerships.Add(new PartnershipSeedRow(
                partnershipId,
                partnership.ClientAccountId,
                partnership.ContractorAccountId,
                partnership.IsArchived));
        }

        foreach (var contract in request.Contracts)
        {
            if (string.IsNullOrWhiteSpace(contract.PartnershipId))
                return new CollaborationTestSeedFailure("MISSING_CONTRACT_PARTNERSHIP_ID");

            if (!Guid.TryParse(contract.PartnershipId, out var partnershipId))
                return new CollaborationTestSeedFailure("INVALID_CONTRACT_PARTNERSHIP_ID");

            if (!TimeOnly.TryParseExact(contract.ArrivalFrom, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var arrivalFrom))
                return new CollaborationTestSeedFailure("INVALID_TIME", Field: "arrivalFrom", Message: "Expected format: HH:mm.");

            if (!TimeOnly.TryParseExact(contract.ArrivalTo, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var arrivalTo))
                return new CollaborationTestSeedFailure("INVALID_TIME", Field: "arrivalTo", Message: "Expected format: HH:mm.");

            Guid contractId;
            if (string.IsNullOrWhiteSpace(contract.Id))
            {
                contractId = Guid.NewGuid();
            }
            else if (!Guid.TryParse(contract.Id, out contractId))
            {
                return new CollaborationTestSeedFailure("INVALID_CONTRACT_ID");
            }

            contracts.Add(new ContractSeedRow(
                contractId,
                partnershipId,
                contract.TemplateDayOfWeek,
                arrivalFrom,
                arrivalTo,
                contract.LeadTimeDays,
                contract.CancellationFreeDays,
                contract.DeviationsRequireJustification));
        }

        foreach (var partnership in partnerships)
        {
            await dbContext.Database.ExecuteSqlInterpolatedAsync(
                $"""
                INSERT INTO collaboration_partnerships
                ("Id", "ClientAccountId", "ContractorAccountId", "IsArchived")
                VALUES
                ({partnership.Id}, {partnership.ClientAccountId}, {partnership.ContractorAccountId}, {partnership.IsArchived})
                ON CONFLICT ("ClientAccountId", "ContractorAccountId")
                DO UPDATE SET "IsArchived" = EXCLUDED."IsArchived";
                """,
                cancellationToken);
        }

        foreach (var contract in contracts)
        {
            var partnershipExists = await dbContext.Set<PartnershipEntity>()
                .AsNoTracking()
                .AnyAsync(x => x.Id == contract.PartnershipId, cancellationToken);
            if (!partnershipExists)
                return new CollaborationTestSeedFailure("UNKNOWN_CONTRACT_PARTNERSHIP_ID");

            var existingContract = await dbContext.Set<ContractEntity>()
                .SingleOrDefaultAsync(x => x.PartnershipId == contract.PartnershipId, cancellationToken);

            if (existingContract is null)
            {
                dbContext.Set<ContractEntity>().Add(new ContractEntity
                {
                    Id = contract.Id,
                    PartnershipId = contract.PartnershipId,
                    Status = ContractStatus.Active,
                    TemplateDayOfWeek = contract.TemplateDayOfWeek,
                    ArrivalFrom = contract.ArrivalFrom,
                    ArrivalTo = contract.ArrivalTo,
                    LeadTimeDays = contract.LeadTimeDays,
                    CancellationFreeDays = contract.CancellationFreeDays,
                    DeviationsRequireJustification = contract.DeviationsRequireJustification,
                    PendingAcceptanceByRole = PartyRole.None,
                    DraftOwnerRole = null,
                    DraftTemplateDayOfWeek = null,
                    DraftArrivalFrom = null,
                    DraftArrivalTo = null,
                    DraftLeadTimeDays = null,
                });
            }
            else
            {
                existingContract.Status = ContractStatus.Active;
                existingContract.TemplateDayOfWeek = contract.TemplateDayOfWeek;
                existingContract.ArrivalFrom = contract.ArrivalFrom;
                existingContract.ArrivalTo = contract.ArrivalTo;
                existingContract.LeadTimeDays = contract.LeadTimeDays;
                existingContract.CancellationFreeDays = contract.CancellationFreeDays;
                existingContract.DeviationsRequireJustification = contract.DeviationsRequireJustification;
                existingContract.PendingAcceptanceByRole = PartyRole.None;
                existingContract.DraftOwnerRole = null;
                existingContract.DraftTemplateDayOfWeek = null;
                existingContract.DraftArrivalFrom = null;
                existingContract.DraftArrivalTo = null;
                existingContract.DraftLeadTimeDays = null;
            }
        }

        if (contracts.Count > 0)
            await dbContext.SaveChangesAsync(cancellationToken);

        return null;
    }

    private static bool HasRole(string role, string expected)
        => string.Equals(role, expected, StringComparison.Ordinal);

    private sealed record PartnershipSeedRow(
        Guid Id,
        Guid ClientAccountId,
        Guid ContractorAccountId,
        bool IsArchived);

    private sealed record ContractSeedRow(
        Guid Id,
        Guid PartnershipId,
        int TemplateDayOfWeek,
        TimeOnly ArrivalFrom,
        TimeOnly ArrivalTo,
        int LeadTimeDays,
        int CancellationFreeDays,
        bool DeviationsRequireJustification);
}
