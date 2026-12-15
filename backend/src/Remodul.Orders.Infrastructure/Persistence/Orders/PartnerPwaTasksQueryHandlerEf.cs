using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class PartnerPwaTasksQueryHandlerEf(
    DbContext db,
    IOrderForemanHistoryStore foremanHistoryStore,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private static readonly string ConfirmedStatusWire = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStepStatus.Confirmed);

    private readonly DbContext _db = db;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<OrdersUseCaseResult> List(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Partner)
            return PermissionDenied();

        var rows = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .Where(order =>
                order.ClientAccountId == actor.TenantAccountId
                && order.PartnerId == actor.AccountId
                && (order.BusinessStatus == OrderStatusMapper.ToWire(OrderStatus.WRealizacji)
                    || order.BusinessStatus == OrderStatusMapper.ToWire(OrderStatus.WystawianieFaktury)))
            .OrderBy(order => order.ExecutionDate)
            .ThenBy(order => order.OrderNumber)
            .Select(order => new PartnerPwaTaskOrderProjection(
                order.Id,
                order.OrderNumber,
                order.Location ?? string.Empty))
            .ToListAsync(ct);

        if (rows.Count == 0)
            return new OrdersUseCaseResult.Success(Results.Ok(new PartnerPwaTasksListResponse([], [])));

        var orderIds = rows.Select(order => order.OrderId).ToArray();
        var afterDecisions = (await _foremanHistoryStore.FindEventPayloads(
                orderIds,
                ForemanHistoryEventKind.AfterPartnerDecided,
                ct))
            .Select(entry => new PartnerPwaTaskAfterDecisionProjection(
                entry.Id,
                entry.OrderId,
                entry.OccurredAt,
                entry.PayloadJson))
            .ToList();

        var confirmedAfterOrderIds = await _db.Set<OrderV2ForemanWorkflowStateEntity>()
            .AsNoTracking()
            .Where(state =>
                orderIds.Contains(state.OrderId)
                && state.AfterStatus == ConfirmedStatusWire)
            .Select(state => state.OrderId)
            .ToHashSetAsync(ct);

        var approvedModernizationProtocolOrderIds = await _modernizationProtocolStateReader.ReadApprovedByOrderIds(orderIds, ct);

        var response = PartnerPwaTaskListProjector.Project(
            rows,
            afterDecisions,
            confirmedAfterOrderIds,
            approvedModernizationProtocolOrderIds);
        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private static OrdersUseCaseResult PermissionDenied()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));
}
