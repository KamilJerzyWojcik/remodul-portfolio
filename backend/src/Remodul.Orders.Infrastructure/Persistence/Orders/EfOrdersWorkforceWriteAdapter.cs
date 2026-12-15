using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersWorkforceWriteAdapter(
    OrdersWorkerCommandHandlerEf workerCommandHandler,
    OrdersOwnWorkerCommandHandlerEf ownWorkerCommandHandler,
    OrdersOrderWorkerCommandHandlerEf orderWorkerCommandHandler)
    : IOrdersWorkforceCommandPort
{
    private readonly OrdersWorkerCommandHandlerEf _workerCommandHandler = workerCommandHandler;
    private readonly OrdersOwnWorkerCommandHandlerEf _ownWorkerCommandHandler = ownWorkerCommandHandler;
    private readonly OrdersOrderWorkerCommandHandlerEf _orderWorkerCommandHandler = orderWorkerCommandHandler;

    public Task<OrdersUseCaseResult> CreateWorker(string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _workerCommandHandler.CreateWorker(firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> UpdateWorker(Guid workerId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _workerCommandHandler.UpdateWorker(workerId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> DeactivateWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        => _workerCommandHandler.DeactivateWorker(workerId, actor, ct);

    public Task<OrdersUseCaseResult> ResetWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        => _workerCommandHandler.ResetWorkerPassword(workerId, actor, ct);

    public Task<OrdersUseCaseResult> CreateOwnWorker(string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _ownWorkerCommandHandler.CreateOwnWorker(firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> UpdateOwnWorker(Guid workerId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _ownWorkerCommandHandler.UpdateOwnWorker(workerId, firstName, lastName, phone, email, actor, ct);

    public Task<OrdersUseCaseResult> DeactivateOwnWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        => _ownWorkerCommandHandler.DeactivateOwnWorker(workerId, actor, ct);

    public Task<OrdersUseCaseResult> ResetOwnWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct)
        => _ownWorkerCommandHandler.ResetOwnWorkerPassword(workerId, actor, ct);

    public Task<OrdersUseCaseResult> CreateOrderWorker(Guid orderId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
        => _orderWorkerCommandHandler.CreateOrderWorker(orderId, firstName, lastName, phone, email, actor, ct);
}
