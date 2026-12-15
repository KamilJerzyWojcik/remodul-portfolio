using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Remodul.Orders.Api;
using Remodul.Orders.Api.Contracts.OrdersV2;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed class OrdersV2ForemanMediaController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    [HttpPost("orders/{orderId:guid}/foreman-media/init")]
    public async Task<IResult> InitForemanMedia(
        Guid orderId,
        InitForemanMediaRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaInitRequest(request);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new InitForemanMediaCommand(
                orderId,
                request.ClientMediaId,
                request.Context,
                request.ObjectId,
                request.ShotKey,
                request.Mime,
                request.Size,
                request.Sha256,
                request.MutationId,
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("orders/{orderId:guid}/foreman-media/{mediaId}/content")]
    [RequestSizeLimit(ForemanMediaLimits.MaxBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ForemanMediaLimits.MaxBytes)]
    [EnableRateLimiting("foreman-media-upload")]
    public async Task<IResult> UploadForemanMediaContent(Guid orderId, string mediaId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaId(mediaId)
            ?? OrdersV2TransportValidators.ValidateUploadContentLength(Request.ContentLength);
        if (validationError is not null)
            return validationError;

        var contentType = string.IsNullOrWhiteSpace(Request.ContentType)
            ? "application/octet-stream"
            : Request.ContentType!;

        var result = await sender.Send(
            new UploadForemanMediaContentCommand(orderId, mediaId, contentType, Request.Body, Request.ContentLength, actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-media/{mediaId}/complete")]
    public async Task<IResult> CompleteForemanMedia(
        Guid orderId,
        string mediaId,
        CompleteForemanMediaRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaTaggingRequest(
            mediaId,
            request.MutationId,
            request.TagValue,
            request.AdditionalTags);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new CompleteForemanMediaCommand(
                orderId,
                mediaId,
                request.MutationId,
                request.TagKind,
                request.TagValue,
                MapTags(request.AdditionalTags),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-media/{mediaId}/complete-replacement")]
    public async Task<IResult> CompleteForemanMediaReplacement(
        Guid orderId,
        string mediaId,
        CompleteForemanMediaReplacementRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaReplacementRequest(
            mediaId,
            request.ReplacementMediaId,
            request.MutationId,
            request.TagValue,
            request.AdditionalTags);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new CompleteForemanMediaReplacementCommand(
                orderId,
                mediaId,
                request.ReplacementMediaId,
                request.MutationId,
                request.TagKind,
                request.TagValue,
                MapTags(request.AdditionalTags),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPut("orders/{orderId:guid}/foreman-media/{mediaId}/tags")]
    public async Task<IResult> UpdateForemanMediaTags(
        Guid orderId,
        string mediaId,
        UpdateForemanMediaTagsRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaTaggingRequest(
            mediaId,
            request.MutationId,
            request.TagValue,
            request.AdditionalTags);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new UpdateForemanMediaTagsCommand(
                orderId,
                mediaId,
                request.MutationId,
                request.TagKind,
                request.TagValue,
                MapTags(request.AdditionalTags),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/foreman-media/{mediaId}/archive")]
    public async Task<IResult> ArchiveForemanMedia(
        Guid orderId,
        string mediaId,
        ArchiveForemanMediaRequest request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaArchiveRequest(
            mediaId,
            request.ReplacementMediaId,
            request.MutationId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(
            new ArchiveForemanMediaCommand(
                orderId,
                mediaId,
                request.Reason.Trim(),
                string.IsNullOrWhiteSpace(request.ReplacementMediaId) ? null : request.ReplacementMediaId.Trim(),
                string.IsNullOrWhiteSpace(request.MutationId) ? null : request.MutationId.Trim(),
                actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/foreman-media/{mediaId}/preview")]
    public async Task<IResult> DownloadForemanMediaPreview(Guid orderId, string mediaId, CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var validationError = OrdersV2TransportValidators.ValidateForemanMediaId(mediaId);
        if (validationError is not null)
            return validationError;

        var result = await sender.Send(new DownloadForemanMediaPreviewQuery(orderId, mediaId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();

    private static List<ForemanPhotoTagDto> MapTags(List<ForemanPhotoTagRequest>? tags)
        => (tags ?? [])
            .Where(tag => !string.IsNullOrWhiteSpace(tag.Kind) && !string.IsNullOrWhiteSpace(tag.Value))
            .Select(tag => new ForemanPhotoTagDto(tag.Kind.Trim(), tag.Value.Trim()))
            .ToList();
}
