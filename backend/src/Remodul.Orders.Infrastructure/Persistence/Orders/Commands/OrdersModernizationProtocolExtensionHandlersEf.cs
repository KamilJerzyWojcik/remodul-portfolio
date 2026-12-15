using System.IO.Compression;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

// Slice 3b — coordinator-only "request revision" handler. Appends a new
// ModernizationProtocolUpdated history snapshot with reviewStatus=
// revision_requested and the coordinator's mandatory comment. Pre-condition:
// the latest signed submission must still be in `pending` state.
public sealed class OrdersRequestModernizationProtocolRevisionCommandHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    ModernizationProtocolStateReader stateReader)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly ModernizationProtocolStateReader _stateReader = stateReader;

    public async Task<OrdersUseCaseResult> RequestRevision(
        Guid orderId,
        string coordinatorComment,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return Forbidden(actor, "request-modernization-protocol-revision");

        if (string.IsNullOrWhiteSpace(coordinatorComment))
            return BadRequest("VALIDATION_REQUIRED_FIELD", "coordinatorComment");

        var trimmed = coordinatorComment.Trim();
        if (trimmed.Length > ModernizationProtocolVocabulary.MaxReviewNoteLength)
            return BadRequest("VALIDATION_MAX_LENGTH", "coordinatorComment");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return Forbidden(actor, "request-modernization-protocol-revision");

        var state = await _stateReader.Read(order.Id, ct);
        if (!state.HasSignedSubmission)
            return Conflict("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

        if (!state.IsPending)
            return Conflict("MODERNIZATION_PROTOCOL_NOT_PENDING");

        var requestedAtUtc = DateTimeOffset.UtcNow;

        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            OccurredAt = requestedAtUtc,
            EventType = ModernizationProtocolVocabulary.HistoryEventType,
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = JsonSerializer.Serialize(new
            {
                generated = new
                {
                    fileName = state.GeneratedFileName,
                    storedPath = state.GeneratedStoredPath,
                    generatedAtUtc = state.GeneratedAtUtc,
                },
                signedSubmission = new
                {
                    submissionId = state.SignedSubmissionId,
                    kind = state.SignedPackageKind,
                    filesCount = state.SignedFilesCount,
                    fileName = state.SignedFileName,
                    storedPath = state.SignedStoredPath,
                    attachments = state.SignedAttachments.Select(attachment => new
                    {
                        fileName = attachment.FileName,
                        storedPath = attachment.StoredPath,
                        contentType = attachment.ContentType,
                        uploadedAtUtc = attachment.UploadedAtUtc,
                    }).ToList(),
                    submittedAtUtc = state.SignedSubmittedAtUtc,
                    reviewStatus = ModernizationProtocolVocabulary.ReviewStatusRevisionRequested,
                    coordinatorComment = trimmed,
                    revisionRequestedAtUtc = requestedAtUtc.ToString("O"),
                    revisionRequestedByAccountId = actor.AccountId,
                },
            }),
        });

        order.UpdatedAt = requestedAtUtc;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(Results.Ok(new
        {
            submissionId = state.SignedSubmissionId,
            reviewStatus = ModernizationProtocolVocabulary.ReviewStatusRevisionRequested,
            coordinatorComment = trimmed,
            revisionRequestedAtUtc = requestedAtUtc.ToString("O"),
        }));
    }

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult BadRequest(string code, string field)
        => new OrdersUseCaseResult.Conflict(Results.Json(new
        {
            code,
            fieldErrors = new[] { new { field, message = "Required." } },
        }, statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult Forbidden(OrdersActorContext actor, string action)
        => new OrdersUseCaseResult.Forbidden(Results.Json(new
        {
            code = "PERMISSION_DENIED",
            fieldErrors = Array.Empty<object>(),
            actor = new { actor.AccountId, role = actor.RoleWire },
            resource = "orders",
            action,
        }, statusCode: StatusCodes.Status403Forbidden));
}

// Slice 3b — download the latest generated modernization protocol PDF.
// Both the coordinator and the partner need to pull the original to read
// what they are signing / approving.
public sealed class OrdersDownloadModernizationProtocolPdfQueryHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService,
    ModernizationProtocolStateReader stateReader)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly ModernizationProtocolStateReader _stateReader = stateReader;

    public async Task<OrdersUseCaseResult> DownloadGenerated(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator && actor.Role != OrdersRole.Partner)
            return Forbidden(actor, "download-modernization-protocol-pdf");

        return await DownloadAt(orderId, actor, "download-modernization-protocol-pdf",
            snapshot => (snapshot.GeneratedFileName, snapshot.GeneratedStoredPath),
            "MODERNIZATION_PROTOCOL_NOT_GENERATED", ct);
    }

    public async Task<OrdersUseCaseResult> DownloadSigned(Guid orderId, OrdersActorContext actor, CancellationToken ct)
        => await DownloadSignedPackage(orderId, actor, ct);

    public async Task<OrdersUseCaseResult> DownloadSignedPackage(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return Forbidden(actor, "download-modernization-protocol-signed-package");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return Forbidden(actor, "download-modernization-protocol-signed-package");

        var state = await _stateReader.Read(order.Id, ct);
        if (!state.HasSignedSubmission || state.SignedAttachments.Count == 0)
            return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

        if (string.Equals(state.SignedPackageKind, ModernizationProtocolVocabulary.PackageKindPhotos, StringComparison.Ordinal))
            return await DownloadZip(order, state.SignedAttachments, ct);

        return await DownloadPdf(state.SignedAttachments[0], ct);
    }

    private async Task<OrdersUseCaseResult> DownloadAt(
        Guid orderId,
        OrdersActorContext actor,
        string action,
        Func<ModernizationProtocolStateSnapshot, (string? FileName, string? StoredPath)> pick,
        string missingCode,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return Forbidden(actor, action);

        var state = await _stateReader.Read(order.Id, ct);
        var (fileName, storedPath) = pick(state);
        if (string.IsNullOrWhiteSpace(fileName) || string.IsNullOrWhiteSpace(storedPath))
            return NotFound(missingCode);

        if (!_documentStorage.IsPathWithinRoot(storedPath))
            return Conflict("VALIDATION_MODERNIZATION_PROTOCOL_PATH_INVALID");

        if (!await _documentStorage.Exists(storedPath, ct))
            return NotFound(missingCode);

        var stream = await _documentStorage.OpenRead(storedPath, ct);
        if (stream is null)
            return NotFound(missingCode);

        return new OrdersUseCaseResult.Success(Results.File(stream, ModernizationProtocolVocabulary.PdfContentType, fileName));
    }

    private async Task<OrdersUseCaseResult> DownloadPdf(
        ModernizationProtocolSignedAttachmentSnapshot attachment,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(attachment.StoredPath))
            return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

        if (!_documentStorage.IsPathWithinRoot(attachment.StoredPath))
            return Conflict("VALIDATION_MODERNIZATION_PROTOCOL_PATH_INVALID");

        if (!await _documentStorage.Exists(attachment.StoredPath, ct))
            return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

        var stream = await _documentStorage.OpenRead(attachment.StoredPath, ct);
        if (stream is null)
            return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

        var contentType = string.IsNullOrWhiteSpace(attachment.ContentType)
            ? ModernizationProtocolVocabulary.PdfContentType
            : attachment.ContentType;

        return new OrdersUseCaseResult.Success(Results.File(stream, contentType, attachment.FileName));
    }

    private async Task<OrdersUseCaseResult> DownloadZip(
        OrderV2OrderEntity order,
        IReadOnlyList<ModernizationProtocolSignedAttachmentSnapshot> attachments,
        CancellationToken ct)
    {
        foreach (var attachment in attachments)
        {
            if (string.IsNullOrWhiteSpace(attachment.StoredPath))
                return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

            if (!_documentStorage.IsPathWithinRoot(attachment.StoredPath))
                return Conflict("VALIDATION_MODERNIZATION_PROTOCOL_PATH_INVALID");

            if (!await _documentStorage.Exists(attachment.StoredPath, ct))
                return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");
        }

        var archive = new MemoryStream();
        using (var zip = new ZipArchive(archive, ZipArchiveMode.Create, leaveOpen: true))
        {
            for (var index = 0; index < attachments.Count; index++)
            {
                var attachment = attachments[index];
                await using var source = await _documentStorage.OpenRead(attachment.StoredPath, ct);
                if (source is null)
                    return NotFound("MODERNIZATION_PROTOCOL_NOT_UPLOADED");

                var entryName = BuildSafeZipEntryName(attachment.FileName, index);
                var entry = zip.CreateEntry(entryName, CompressionLevel.Fastest);
                await using var destination = entry.Open();
                await source.CopyToAsync(destination, ct);
            }
        }

        archive.Position = 0;
        var fileName = $"signed-modernization-protocol-{SanitizeArchiveName(order.OrderNumber, order.Id)}.zip";
        return new OrdersUseCaseResult.Success(Results.File(archive, ModernizationProtocolVocabulary.ZipContentType, fileName));
    }

    private static string BuildSafeZipEntryName(string? fileName, int index)
    {
        var safeName = OrdersV2FileStorageRules.SanitizeDisplayFileName(
            Path.GetFileName(fileName ?? string.Empty),
            $"signed-modernization-protocol-{index + 1}.jpg");
        return $"{index + 1:00}-{safeName}";
    }

    private static string SanitizeArchiveName(string? orderNumber, Guid orderId)
    {
        var raw = string.IsNullOrWhiteSpace(orderNumber) ? orderId.ToString("N") : orderNumber.Trim();
        var sanitized = new string(raw.Select(ch => char.IsLetterOrDigit(ch) || ch is '-' or '_' ? ch : '-').ToArray()).Trim('-');
        return string.IsNullOrWhiteSpace(sanitized) ? orderId.ToString("N") : sanitized;
    }

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult Forbidden(OrdersActorContext actor, string action)
        => new OrdersUseCaseResult.Forbidden(Results.Json(new
        {
            code = "PERMISSION_DENIED",
            fieldErrors = Array.Empty<object>(),
            actor = new { actor.AccountId, role = actor.RoleWire },
            resource = "orders",
            action,
        }, statusCode: StatusCodes.Status403Forbidden));
}
