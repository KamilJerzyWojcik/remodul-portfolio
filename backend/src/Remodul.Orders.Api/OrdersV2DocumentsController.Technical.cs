using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;

public sealed partial class OrdersV2DocumentsController
{
    [HttpPost("orders/{orderId:guid}/technical-pdf/{technology}")]
    [RequestSizeLimit(OrdersDocumentUploadLimits.MaxFileBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = OrdersDocumentUploadLimits.MaxFileBytes)]
    public async Task<IResult> UploadTechnicalPdf(
        Guid orderId,
        string technology,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var scopeDenial = await DenyIfOrderOutOfScope(orderId, actor, "upload-technical-pdf", ct);
        if (scopeDenial is not null)
            return scopeDenial;

        var (formOrNull, formError) = await ReadFormSafely(ct);
        if (formError is not null)
            return formError;
        var form = formOrNull!;

        var upload = BuildSingleFileUpload(form.Files["file"]);
        var result = await _sender.Send(new UploadTechnicalPdfCommand(orderId, technology, upload, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/technical-pdf/{technology}")]
    public async Task<IResult> DownloadTechnicalPdf(
        Guid orderId,
        string technology,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadTechnicalPdfQuery(orderId, technology, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/technical-evidence/aggregates-location")]
    [RequestSizeLimit(OrdersDocumentUploadLimits.MaxFileBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = OrdersDocumentUploadLimits.MaxFileBytes)]
    public async Task<IResult> UploadAggregatesLocationEvidence(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var scopeDenial = await DenyIfOrderOutOfScope(orderId, actor, "upload-aggregates-location-evidence", ct);
        if (scopeDenial is not null)
            return scopeDenial;

        var (formOrNull, formError) = await ReadFormSafely(ct);
        if (formError is not null)
            return formError;
        var form = formOrNull!;

        var upload = BuildSingleFileUpload(form.Files["file"]);
        var result = await _sender.Send(new UploadAggregatesLocationEvidenceCommand(orderId, upload, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/technical-evidence/aggregates-location")]
    public async Task<IResult> DownloadAggregatesLocationEvidence(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadAggregatesLocationEvidenceQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpDelete("orders/{orderId:guid}/technical-evidence/aggregates-location")]
    public async Task<IResult> DeleteAggregatesLocationEvidence(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeleteAggregatesLocationEvidenceCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/technical-evidence/additional-files")]
    [RequestSizeLimit(OrdersDocumentUploadLimits.MaxFileBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = OrdersDocumentUploadLimits.MaxFileBytes)]
    public async Task<IResult> UploadAdditionalTechnicalAttachment(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var scopeDenial = await DenyIfOrderOutOfScope(orderId, actor, "upload-additional-technical-attachment", ct);
        if (scopeDenial is not null)
            return scopeDenial;

        var (formOrNull, formError) = await ReadFormSafely(ct);
        if (formError is not null)
            return formError;
        var form = formOrNull!;

        var upload = BuildSingleFileUpload(form.Files["file"]);
        var result = await _sender.Send(new UploadAdditionalTechnicalAttachmentCommand(orderId, upload, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/technical-evidence/additional-files/{attachmentId:guid}")]
    public async Task<IResult> DownloadAdditionalTechnicalAttachment(
        Guid orderId,
        Guid attachmentId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadAdditionalTechnicalAttachmentQuery(orderId, attachmentId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpDelete("orders/{orderId:guid}/technical-evidence/additional-files/{attachmentId:guid}")]
    public async Task<IResult> DeleteAdditionalTechnicalAttachment(
        Guid orderId,
        Guid attachmentId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DeleteAdditionalTechnicalAttachmentCommand(orderId, attachmentId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    private static OrdersDocumentUpload BuildSingleFileUpload(IFormFile? file)
        => file is null
            ? OrdersDocumentUpload.Empty
            : new OrdersDocumentUpload([MapFile(file)]);

    private async Task<IResult?> DenyIfOrderOutOfScope(Guid orderId, OrdersActorContext actor, string action, CancellationToken ct)
    {
        var scopeResult = await _sender.Send(new GetOrderQuery(orderId, actor), ct);
        return scopeResult switch
        {
            OrdersUseCaseResult.Success => null,
            OrdersUseCaseResult.Forbidden or OrdersUseCaseResult.TenantScopeViolation => TenantScopeViolation(actor, action),
            _ => OrdersUseCaseResultMapper.ToHttpResult(scopeResult),
        };
    }

    private static IResult TenantScopeViolation(OrdersActorContext actor, string action)
        => Results.Json(
            new
            {
                code = "TENANT_SCOPE_VIOLATION",
                fieldErrors = new[]
                {
                    new { field = "resource", message = "orders" },
                    new { field = "action", message = action },
                    new { field = "role", message = actor.RoleWire },
                },
            },
            statusCode: StatusCodes.Status403Forbidden);

    private async Task<(IFormCollection? Form, IResult? Error)> ReadFormSafely(CancellationToken ct)
    {
        if (Request.ContentLength > OrdersDocumentUploadLimits.MaxFileBytes)
        {
            return (null, PayloadTooLarge());
        }

        try
        {
            return (await Request.ReadFormAsync(ct), null);
        }
        catch (Exception ex) when (ex is InvalidOperationException or InvalidDataException or IOException)
        {
            if (IsRequestBodyTooLarge(ex))
            {
                return (null, PayloadTooLarge());
            }

            return (null, Results.Json(
                new
                {
                    code = "VALIDATION_INVALID_PAYLOAD",
                    fieldErrors = new[] { new { field = "form", message = "Invalid multipart form data." } },
                },
                statusCode: StatusCodes.Status400BadRequest));
        }
    }

    private static IResult PayloadTooLarge()
        => Results.Json(
            new
            {
                code = "PAYLOAD_TOO_LARGE",
                message = "PAYLOAD_TOO_LARGE",
            },
            statusCode: StatusCodes.Status413PayloadTooLarge);

    private static bool IsRequestBodyTooLarge(Exception exception)
    {
        var message = exception.Message;
        return message.Contains("too large", StringComparison.OrdinalIgnoreCase)
            || message.Contains("Multipart body length limit", StringComparison.OrdinalIgnoreCase);
    }

    private static OrdersDocumentUploadFile MapFile(IFormFile file)
        => new(
            FileName: file.FileName,
            ContentType: file.ContentType,
            Length: file.Length,
            OpenReadStream: file.OpenReadStream);
}
