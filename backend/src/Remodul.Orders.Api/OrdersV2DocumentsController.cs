using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Remodul.Orders.Api;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;

[ApiController]
[Authorize(Policy = "CompanyOnly")]
[Route("api/orders-v2")]
public sealed partial class OrdersV2DocumentsController(
    ISender sender,
    OrdersActorContextResolver actorContextResolver) : ControllerBase
{
    private const int CroQuantityKgMaxLength = 32;
    private readonly ISender _sender = sender;

    private static IResult PermissionDenied()
        => OrdersValidationProblemFactory.PermissionDenied();

    private async Task<OrdersActorContext?> ResolveActor(CancellationToken ct)
        => await actorContextResolver.Resolve(User, ct);

    [HttpPost("orders/{orderId:guid}/modernization-protocol/generate")]
    public async Task<IResult> GenerateModernizationProtocolPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GenerateModernizationProtocolPdfCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/modernization-protocol/upload-signed")]
    [RequestSizeLimit(ModernizationProtocolVocabulary.MaxSignedPackageBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ModernizationProtocolVocabulary.MaxSignedPackageBytes)]
    public async Task<IResult> UploadSignedModernizationProtocol(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var scopeDenial = await DenyIfOrderOutOfScope(orderId, actor, "upload-signed-modernization-protocol", ct);
        if (scopeDenial is not null)
            return scopeDenial;

        var (formOrNull, formError) = await ReadFormSafely(ct);
        if (formError is not null)
            return formError;
        var form = formOrNull!;

        var files = form.Files.GetFiles("files");
        if (files.Count == 0)
        {
            var single = form.Files["file"];
            files = single is null ? [] : [single];
        }

        var upload = new OrdersDocumentUpload(files.Select(MapFile).ToList());
        var result = await _sender.Send(new UploadSignedModernizationProtocolCommand(orderId, upload, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/modernization-protocol/approve")]
    public async Task<IResult> ApproveSignedModernizationProtocol(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ApproveSignedModernizationProtocolCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/modernization-protocol/request-revision")]
    public async Task<IResult> RequestModernizationProtocolRevision(
        Guid orderId,
        [FromBody] RequestModernizationProtocolRevisionRequest? request,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var comment = request?.CoordinatorComment?.Trim() ?? string.Empty;
        var result = await _sender.Send(new RequestModernizationProtocolRevisionCommand(orderId, comment, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/modernization-protocol/pdf")]
    public async Task<IResult> DownloadGeneratedModernizationProtocolPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadGeneratedModernizationProtocolPdfQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/modernization-protocol/signed-pdf")]
    public async Task<IResult> DownloadSignedModernizationProtocolPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadSignedModernizationProtocolPdfQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/modernization-protocol/signed-package")]
    public async Task<IResult> DownloadSignedModernizationProtocolPackage(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadSignedModernizationProtocolPackageQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/work-documentation/generated-pdf/generate")]
    public async Task<IResult> GenerateWorkDocumentationPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GenerateWorkDocumentationPdfCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/documents")]
    public async Task<IResult> GetOrderDocuments(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetOrderDocumentsQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/work-documentation/generated-pdf")]
    public async Task<IResult> GetGeneratedWorkDocumentationPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetGeneratedWorkDocumentationPdfQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/work-documentation/generated-pdf/download")]
    public async Task<IResult> DownloadGeneratedWorkDocumentationPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadGeneratedWorkDocumentationPdfQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/work-documentation/sealed-pdf/download")]
    public async Task<IResult> DownloadSealedWorkDocumentationPdf(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadSealedWorkDocumentationPdfQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/work-documentation/coordinator-approval")]
    public async Task<IResult> ApproveWorkDocumentation(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new ApproveWorkDocumentationCommand(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpPost("orders/{orderId:guid}/work-documentation/cro-gas/confirm")]
    [RequestSizeLimit(OrdersDocumentUploadLimits.MaxFileBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = OrdersDocumentUploadLimits.MaxFileBytes)]
    public async Task<IResult> ConfirmCoordinatorCroGas(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var scopeDenial = await DenyIfOrderOutOfScope(orderId, actor, "confirm-cro-gas", ct);
        if (scopeDenial is not null)
            return scopeDenial;

        var (formOrNull, formError) = await ReadFormSafely(ct);
        if (formError is not null)
            return formError;
        var form = formOrNull!;

        var quantityKg = form["quantityKg"].ToString().Trim();
        if (string.IsNullOrWhiteSpace(quantityKg))
        {
            return Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field = "quantityKg", message = "Required." } },
                },
                statusCode: StatusCodes.Status400BadRequest);
        }

        if (quantityKg.Length > CroQuantityKgMaxLength)
        {
            return Results.Json(
                new
                {
                    code = "VALIDATION_MAX_LENGTH",
                    fieldErrors = new[] { new { field = "quantityKg", message = $"Must be at most {CroQuantityKgMaxLength} characters." } },
                },
                statusCode: StatusCodes.Status400BadRequest);
        }

        var files = new List<OrdersDocumentUploadFile>();
        var nameplateFile = form.Files["nameplateFile"];
        if (nameplateFile is not null)
            files.Add(MapFile(nameplateFile));

        var scaleWithCylinderFile = form.Files["scaleWithCylinderFile"];
        if (scaleWithCylinderFile is not null)
            files.Add(MapFile(scaleWithCylinderFile));

        var result = await _sender.Send(
            new ConfirmCoordinatorCroGasCommand(orderId, quantityKg, new OrdersDocumentUpload(files), actor),
            ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/work-documentation/cro-gas/{slotKey}/preview")]
    public async Task<IResult> DownloadCoordinatorCroGasPhotoPreview(
        Guid orderId,
        string slotKey,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new DownloadCoordinatorCroGasPhotoQuery(orderId, slotKey, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    [HttpGet("orders/{orderId:guid}/work-documentation/coordinator-approval")]
    public async Task<IResult> GetWorkDocumentationApproval(
        Guid orderId,
        CancellationToken ct)
    {
        var actor = await ResolveActor(ct);
        if (actor is null)
            return PermissionDenied();

        var result = await _sender.Send(new GetWorkDocumentationApprovalQuery(orderId, actor), ct);
        return OrdersUseCaseResultMapper.ToHttpResult(result);
    }

    public sealed record RequestModernizationProtocolRevisionRequest(string? CoordinatorComment);
}
