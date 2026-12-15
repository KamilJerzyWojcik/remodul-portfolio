using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.Ports;

public interface IOrdersWorkforceCommandPort
{
    Task<OrdersUseCaseResult> CreateWorker(
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdateWorker(
        Guid workerId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DeactivateWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ResetWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> CreateOwnWorker(
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> UpdateOwnWorker(
        Guid workerId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);

    Task<OrdersUseCaseResult> DeactivateOwnWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct);
    Task<OrdersUseCaseResult> ResetOwnWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct);

    Task<OrdersUseCaseResult> CreateOrderWorker(
        Guid orderId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct);
}
