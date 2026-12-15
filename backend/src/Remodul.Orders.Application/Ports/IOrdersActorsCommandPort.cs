using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersActorsCommandPort
{
    Task<OrdersUseCaseResult> CreatePartner(
        string firstName,
        string lastName,
        string phone,
        string email,
        string? password,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdatePartner(
        Guid partnerId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DeactivatePartner(Guid partnerId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ResetPartnerPassword(Guid partnerId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> CreateWarehouseman(
        string firstName,
        string lastName,
        string phone,
        string email,
        string? password,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdateWarehouseman(
        Guid warehousemanId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DeactivateWarehouseman(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ResetWarehousemanPassword(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> CreateSpecialist(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> UpdateSpecialist(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ResetSpecialistPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DeactivateSpecialist(Guid accountId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> CreateCoordinator(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> UpdateCoordinator(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ResetCoordinatorPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DeactivateCoordinator(Guid accountId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> CreateSubcontractor(
        string firstName,
        string lastName,
        string phone,
        string email,
        string? password,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdateSubcontractor(
        Guid subcontractorId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> ResetSubcontractorPassword(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> DeactivateSubcontractor(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct);
}
