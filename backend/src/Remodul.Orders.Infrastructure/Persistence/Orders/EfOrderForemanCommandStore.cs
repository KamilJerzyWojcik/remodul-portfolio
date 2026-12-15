using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderForemanCommandStore(
    DbContext db,
    OrdersReadScopeService scopeService)
    : IOrderForemanCommandStore
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly Dictionary<Guid, OrderV2ForemanWorkflowStateEntity> _workflowStateEntities = [];

    public async Task<ForemanOrderCommandScope?> LoadOrder(Guid orderId, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .Where(x => x.Id == orderId)
            .Select(x => new ForemanOrderCommandScope(
                x.Id,
                x.ClientAccountId,
                x.ContractorAccountId,
                x.PartnerId,
                x.BusinessStatus))
            .SingleOrDefaultAsync(ct);

        return order;
    }

    public async Task<bool> IsOrderInActorScope(OrdersActorContext actor, Guid orderId, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);

        return order is not null && await _scopeService.IsOrderInActorScope(actor, order, ct);
    }

    public async Task<OrderForemanWorkflowState> GetWorkflowState(Guid orderId, CancellationToken ct)
    {
        var entity = await GetOrCreateWorkflowStateEntity(orderId, ct);
        return OrderForemanWorkflowStateStore.ToState(entity);
    }

    public void ApplyWorkflowState(Guid orderId, OrderForemanWorkflowState state, DateTimeOffset updatedAt)
    {
        if (!_workflowStateEntities.TryGetValue(orderId, out var entity))
        {
            throw new InvalidOperationException("Workflow state must be loaded before it can be updated.");
        }

        OrderForemanWorkflowStateStore.Apply(entity, state, updatedAt);
    }

    public Task SaveChanges(CancellationToken ct)
        => _db.SaveChangesAsync(ct);

    private async Task<OrderV2ForemanWorkflowStateEntity> GetOrCreateWorkflowStateEntity(Guid orderId, CancellationToken ct)
    {
        if (_workflowStateEntities.TryGetValue(orderId, out var existing))
        {
            return existing;
        }

        var order = await _db.Set<OrderV2OrderEntity>()
            .SingleAsync(x => x.Id == orderId, ct);
        var entity = await OrderForemanWorkflowStateStore.GetOrCreate(_db, order, ct);
        _workflowStateEntities[orderId] = entity;
        return entity;
    }
}
