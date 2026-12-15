using Microsoft.EntityFrameworkCore;
using Remodul.Collaboration.Application.Ports;
using Remodul.Collaboration.Domain;

namespace Remodul.Collaboration.Infrastructure;

public sealed class EfContractRepository(DbContext dbContext) : IContractRepository
{
    private readonly DbContext _dbContext = dbContext;
    private DbSet<ContractEntity> Contracts => _dbContext.Set<ContractEntity>();

    public async Task<DemolitionContract?> GetById(Guid contractId, CancellationToken cancellationToken)
    {
        var entity = await Contracts
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == contractId, cancellationToken);

        return entity is null ? null : Map(entity);
    }

    public async Task<DemolitionContract?> GetByPartnershipId(Guid partnershipId, CancellationToken cancellationToken)
    {
        var entity = await Contracts
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.PartnershipId == partnershipId, cancellationToken);

        return entity is null ? null : Map(entity);
    }

    public async Task Add(DemolitionContract contract, CancellationToken cancellationToken)
    {
        Contracts.Add(new ContractEntity
        {
            Id = contract.Id,
            PartnershipId = contract.PartnershipId,
            Status = contract.Status,
            TemplateDayOfWeek = contract.TemplateDayOfWeek,
            ArrivalFrom = contract.ArrivalFrom,
            ArrivalTo = contract.ArrivalTo,
            LeadTimeDays = contract.LeadTimeDays,
            CancellationFreeDays = contract.CancellationFreeDays,
            DeviationsRequireJustification = contract.DeviationsRequireJustification,
            PendingAcceptanceByRole = contract.PendingAcceptanceByRole,
            DraftOwnerRole = contract.DraftOwnerRole,
            DraftTemplateDayOfWeek = contract.DraftTemplateDayOfWeek,
            DraftArrivalFrom = contract.DraftArrivalFrom,
            DraftArrivalTo = contract.DraftArrivalTo,
            DraftLeadTimeDays = contract.DraftLeadTimeDays,
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task Update(DemolitionContract contract, CancellationToken cancellationToken)
    {
        var entity = await Contracts.SingleOrDefaultAsync(x => x.Id == contract.Id, cancellationToken);
        if (entity is null)
            throw new InvalidOperationException($"Contract '{contract.Id}' not found.");

        entity.Status = contract.Status;
        entity.TemplateDayOfWeek = contract.TemplateDayOfWeek;
        entity.ArrivalFrom = contract.ArrivalFrom;
        entity.ArrivalTo = contract.ArrivalTo;
        entity.LeadTimeDays = contract.LeadTimeDays;
        entity.PendingAcceptanceByRole = contract.PendingAcceptanceByRole;
        entity.DraftOwnerRole = contract.DraftOwnerRole;
        entity.DraftTemplateDayOfWeek = contract.DraftTemplateDayOfWeek;
        entity.DraftArrivalFrom = contract.DraftArrivalFrom;
        entity.DraftArrivalTo = contract.DraftArrivalTo;
        entity.DraftLeadTimeDays = contract.DraftLeadTimeDays;

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    private static DemolitionContract Map(ContractEntity entity)
        => new(
            id: entity.Id,
            partnershipId: entity.PartnershipId,
            status: entity.Status,
            templateDayOfWeek: entity.TemplateDayOfWeek,
            arrivalFrom: entity.ArrivalFrom,
            arrivalTo: entity.ArrivalTo,
            leadTimeDays: entity.LeadTimeDays,
            cancellationFreeDays: entity.CancellationFreeDays,
            deviationsRequireJustification: entity.DeviationsRequireJustification,
            pendingAcceptanceByRole: entity.PendingAcceptanceByRole,
            draftOwnerRole: entity.DraftOwnerRole,
            draftTemplateDayOfWeek: entity.DraftTemplateDayOfWeek,
            draftArrivalFrom: entity.DraftArrivalFrom,
            draftArrivalTo: entity.DraftArrivalTo,
            draftLeadTimeDays: entity.DraftLeadTimeDays);
}
