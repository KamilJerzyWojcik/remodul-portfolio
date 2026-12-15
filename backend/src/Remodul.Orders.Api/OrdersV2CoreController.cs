using System.Text.Json.Nodes;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2CoreController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    private static readonly string[] AllowedOrderStatuses = Enum
        .GetValues<OrderStatus>()
        .Select(OrderStatusMapper.ToWire)
        .Where(value => !string.IsNullOrWhiteSpace(value))
        .ToArray();

    [HttpPost("orders")]
    public async Task<IResult> CreateOrder(CreateOrderV2Request request, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new CreateOrderCommand(
            request.OrderType,
            request.ExecutorCompanyId,
            request.PartnerId,
            request.Location,
            request.SapNumber,
            request.ExecutionDate,
            request.ExceptionMode,
            request.ExceptionJustification,
            actor), ct);

        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("orders/{orderId:guid}/stages/{stage}")]
    public async Task<IResult> UpdateStageData(Guid orderId, string stage, JsonObject payload, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new UpdateOrderStageDataCommand(orderId, stage, payload, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("orders/{orderId:guid}/warehouse-delivery-objects")]
    public async Task<IResult> ReplaceWarehouseDeliveryObjects(
        Guid orderId,
        List<ReplaceOrderV2WarehouseDeliveryObjectItemRequest> request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(
            new ReplaceWarehouseDeliveryObjectsCommand(
                orderId,
                (request ?? [])
                    .Select(item => new OrderWarehouseDeliveryObjectInput(item.ObjectId, item.Name, item.Quantity, item.TransportToWarehouse))
                    .ToList(),
                actor),
            ct);

        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("warehouse-delivery-object-catalog")]
    public async Task<IResult> GetWarehouseDeliveryObjectCatalog(CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetWarehouseDeliveryObjectCatalogQuery(actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/transitions/{transitionAction}")]
    public async Task<IResult> TransitionBusinessStatus(Guid orderId, string transitionAction, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        if (!OrderTransitionActionMapper.TryParse(transitionAction, out var parsedAction))
            return OrdersValidationProblemFactory.TransitionNotAllowed();

        var result = await sender.Send(new TransitionOrderStatusCommand(orderId, parsedAction, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/exception-decision")]
    public async Task<IResult> DecideException(
        Guid orderId,
        DecideOrderV2ExceptionRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        if (!OrderExceptionDecisionMapper.TryParse(request.Decision, out var parsedDecision))
        {
            return OrdersValidationProblemFactory.ValidationRequired(
                [("decision", "Supported: Approved or Rejected.")])!;
        }

        var result = await sender.Send(new DecideOrderExceptionCommand(orderId, parsedDecision, request.Reason, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/subcontractor-assignment")]
    public async Task<IResult> AssignSubcontractor(
        Guid orderId,
        AssignOrderV2SubcontractorRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new AssignSubcontractorCommand(orderId, request.SubcontractorId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/subcontractor-assignment/revoke")]
    public async Task<IResult> RevokeSubcontractorAssignment(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new RevokeSubcontractorAssignmentCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/subcontractor-assignment/complete")]
    public async Task<IResult> CompleteCrewBySubcontractor(
        Guid orderId,
        CompleteOrderV2CrewRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new CompleteCrewBySubcontractorCommand(orderId, request.ForemanWorkerId, request.WorkerIds, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/history")]
    public async Task<IResult> GetOrderHistory(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetOrderHistoryQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/coordinator-timeline")]
    public async Task<IResult> GetCoordinatorTimeline(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetCoordinatorTimelineQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}")]
    public async Task<IResult> GetOrder(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetOrderQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/partner-view")]
    public async Task<IResult> GetPartnerOrderView(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetPartnerOrderViewQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders")]
    public async Task<IResult> ListOrders(string? status, bool? requiresAction, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var normalizedStatus = string.IsNullOrWhiteSpace(status) ? null : status.Trim();
        if (!string.IsNullOrWhiteSpace(normalizedStatus) && !OrderStatusMapper.TryParse(normalizedStatus, out _))
        {
            return OrdersValidationProblemFactory.ValidationRequired(
                [("status", $"Supported values: {string.Join(", ", AllowedOrderStatuses)}.")])!;
        }

        var result = await sender.Send(new ListOrdersQuery(normalizedStatus, requiresAction, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();
}
