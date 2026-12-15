using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersActorsWriteAdapter(
    OrdersPartnerCommandHandlerEf partnerCommandHandler,
    OrdersWarehousemanCommandHandlerEf warehousemanCommandHandler,
    OrdersSpecialistCommandHandlerEf specialistCommandHandler,
    OrdersCoordinatorCommandHandlerEf coordinatorCommandHandler,
    OrdersSubcontractorCommandHandlerEf subcontractorCommandHandler)
    : IOrdersActorsCommandPort
{
    private readonly OrdersPartnerCommandHandlerEf _partnerCommandHandler = partnerCommandHandler;
    private readonly OrdersWarehousemanCommandHandlerEf _warehousemanCommandHandler = warehousemanCommandHandler;
    private readonly OrdersSpecialistCommandHandlerEf _specialistCommandHandler = specialistCommandHandler;
    private readonly OrdersCoordinatorCommandHandlerEf _coordinatorCommandHandler = coordinatorCommandHandler;
    private readonly OrdersSubcontractorCommandHandlerEf _subcontractorCommandHandler = subcontractorCommandHandler;

    public Task<OrdersUseCaseResult> CreatePartner(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        => _partnerCommandHandler.CreatePartner(firstName, lastName, phone, email, password, actor, ct);

    public Task<OrdersUseCaseResult> UpdatePartner(Guid partnerId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _partnerCommandHandler.UpdatePartner(partnerId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> DeactivatePartner(Guid partnerId, OrdersActorContext actor, CancellationToken ct)
        => _partnerCommandHandler.DeactivatePartner(partnerId, actor, ct);

    public Task<OrdersUseCaseResult> ResetPartnerPassword(Guid partnerId, OrdersActorContext actor, CancellationToken ct)
        => _partnerCommandHandler.ResetPartnerPassword(partnerId, actor, ct);

    public Task<OrdersUseCaseResult> CreateWarehouseman(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        => _warehousemanCommandHandler.CreateWarehouseman(firstName, lastName, phone, email, password, actor, ct);

    public Task<OrdersUseCaseResult> UpdateWarehouseman(Guid warehousemanId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _warehousemanCommandHandler.UpdateWarehouseman(warehousemanId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> DeactivateWarehouseman(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct)
        => _warehousemanCommandHandler.DeactivateWarehouseman(warehousemanId, actor, ct);

    public Task<OrdersUseCaseResult> ResetWarehousemanPassword(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct)
        => _warehousemanCommandHandler.ResetWarehousemanPassword(warehousemanId, actor, ct);

    public Task<OrdersUseCaseResult> CreateSpecialist(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        => _specialistCommandHandler.CreateSpecialist(firstName, lastName, phone, email, password, actor, ct);

    public Task<OrdersUseCaseResult> UpdateSpecialist(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _specialistCommandHandler.UpdateSpecialist(accountId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> ResetSpecialistPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        => _specialistCommandHandler.ResetSpecialistPassword(accountId, actor, ct);

    public Task<OrdersUseCaseResult> DeactivateSpecialist(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        => _specialistCommandHandler.DeactivateSpecialist(accountId, actor, ct);

    public Task<OrdersUseCaseResult> CreateCoordinator(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        => _coordinatorCommandHandler.CreateCoordinator(firstName, lastName, phone, email, password, actor, ct);

    public Task<OrdersUseCaseResult> UpdateCoordinator(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _coordinatorCommandHandler.UpdateCoordinator(accountId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> ResetCoordinatorPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        => _coordinatorCommandHandler.ResetCoordinatorPassword(accountId, actor, ct);

    public Task<OrdersUseCaseResult> DeactivateCoordinator(Guid accountId, OrdersActorContext actor, CancellationToken ct)
        => _coordinatorCommandHandler.DeactivateCoordinator(accountId, actor, ct);

    public Task<OrdersUseCaseResult> CreateSubcontractor(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
        => _subcontractorCommandHandler.CreateSubcontractor(firstName, lastName, phone, email, password, actor, ct);

    public Task<OrdersUseCaseResult> UpdateSubcontractor(Guid subcontractorId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _subcontractorCommandHandler.UpdateSubcontractor(subcontractorId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> ResetSubcontractorPassword(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
        => _subcontractorCommandHandler.ResetSubcontractorPassword(subcontractorId, actor, ct);

    public Task<OrdersUseCaseResult> DeactivateSubcontractor(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
        => _subcontractorCommandHandler.DeactivateSubcontractor(subcontractorId, actor, ct);
}
