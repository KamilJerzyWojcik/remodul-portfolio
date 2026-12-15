using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Remodul.Orders.Api;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2WarehousemanReceiptController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    [HttpGet("orders/{orderId:guid}/warehouseman-objects/{objectId:guid}")]
    public async Task<IResult> GetWarehousemanObjectDetail(Guid orderId, Guid objectId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new GetWarehousemanObjectDetailQuery(orderId, objectId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/warehouseman-task/complete")]
    public async Task<IResult> CompleteWarehousemanTask(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new CompleteWarehousemanTaskCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/warehouseman-task/cancel")]
    public async Task<IResult> CancelWarehousemanTask(Guid orderId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await sender.Send(new CancelWarehousemanTaskCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/warehouseman-objects/{objectId:guid}/receipt-slots/{slotKey}/preview")]
    public async Task<IResult> DownloadWarehousemanReceiptSlotPreview(
        Guid orderId,
        Guid objectId,
        string slotKey,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateWarehousemanReceiptSlotKey(slotKey);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(new DownloadWarehousemanReceiptSlotPreviewQuery(orderId, objectId, slotKey, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("orders/{orderId:guid}/warehouseman-objects/{objectId:guid}/receipt-slots/{slotKey}/content")]
    [RequestSizeLimit(ForemanMediaLimits.MaxBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ForemanMediaLimits.MaxBytes)]
    [EnableRateLimiting("foreman-media-upload")]
    public async Task<IResult> SaveWarehousemanReceiptSlotContent(
        Guid orderId,
        Guid objectId,
        string slotKey,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateWarehousemanReceiptSlotKey(slotKey)
            ?? OrdersV2TransportValidators.ValidateUploadContentLength(Request.ContentLength);
        if (validationError is not null)
            return validationError;

        var contentType = string.IsNullOrWhiteSpace(Request.ContentType)
            ? "application/octet-stream"
            : Request.ContentType!;

        var result = await sender.Send(
            new SaveWarehousemanReceiptSlotContentCommand(orderId, objectId, slotKey, contentType, Request.Body, Request.ContentLength, actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();
}
