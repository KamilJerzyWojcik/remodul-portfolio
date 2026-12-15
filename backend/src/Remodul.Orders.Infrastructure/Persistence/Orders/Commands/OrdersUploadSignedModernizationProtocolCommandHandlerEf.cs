using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

// Partner-only handler. Accepts either one signed PDF or a photo package
// of the signed protocol, then appends a history event flipping the
// review status to "pending".
public sealed class OrdersUploadSignedModernizationProtocolCommandHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService,
    ModernizationProtocolStateReader stateReader)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly ModernizationProtocolStateReader _stateReader = stateReader;

    public async Task<OrdersUseCaseResult> UploadSignedModernizationProtocol(
        Guid orderId,
        OrdersDocumentUpload upload,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Partner)
            return Forbidden(actor, "upload-signed-modernization-protocol");

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return Forbidden(actor, "upload-signed-modernization-protocol");

        var state = await _stateReader.Read(order.Id, ct);
        if (!state.IsGenerated)
            return Conflict("MODERNIZATION_PROTOCOL_NOT_GENERATED");

        if (state.IsApproved)
            return Conflict("MODERNIZATION_PROTOCOL_ALREADY_APPROVED");

        var submittedAtUtc = DateTimeOffset.UtcNow;
        var submissionId = Guid.NewGuid();
        var uploadDecision = ModernizationProtocolSignedUploadPolicy.Validate(
            new ModernizationProtocolSignedUploadInput(
                upload.Files.Select(file => new ModernizationProtocolSignedUploadFile(
                    file.FileName,
                    file.ContentType,
                    file.Length)).ToList()));

        if (!uploadDecision.Allowed)
        {
            return uploadDecision.Code == "VALIDATION_FILE_TOO_LARGE"
                ? PayloadTooLarge(uploadDecision.Code)
                : Validation(uploadDecision.Code ?? "VALIDATION_FAILED", uploadDecision.Field ?? "files", uploadDecision.Message ?? "Invalid upload.");
        }

        var packageKind = uploadDecision.PackageKind ?? ModernizationProtocolSignedPackageKind.Pdf;
        var attachments = new List<ModernizationProtocolStoredAttachment>();
        for (var index = 0; index < upload.Files.Count; index++)
        {
            var file = upload.Files[index];
            var displayFileName = ResolveDisplayFileName(file, packageKind, index);
            var storageFileName = OrdersV2FileStorageRules.BuildTimestampedStorageFileName(
                $"{index + 1:00}-{displayFileName}",
                ResolveFallbackFileName(file, packageKind, index));
            var storedPath = _documentStorage.BuildStoredPath(
                order.Id,
                Path.Combine(ModernizationProtocolVocabulary.StorageFolderSigned, submissionId.ToString("N")),
                storageFileName);

            await using var source = file.OpenReadStream();
            await _documentStorage.Save(storedPath, source, ct);

            attachments.Add(new ModernizationProtocolStoredAttachment(
                FileName: displayFileName,
                StoredPath: storedPath,
                ContentType: file.ContentType?.Trim() ?? string.Empty,
                UploadedAtUtc: submittedAtUtc.ToString("O")));
        }

        var primaryAttachment = attachments[0];
        var packageKindWire = ToWire(packageKind);

        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = order.Id,
            OccurredAt = submittedAtUtc,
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
                    submissionId = submissionId.ToString(),
                    kind = packageKindWire,
                    filesCount = attachments.Count,
                    fileName = primaryAttachment.FileName,
                    storedPath = primaryAttachment.StoredPath,
                    attachments = attachments.Select(attachment => new
                    {
                        fileName = attachment.FileName,
                        storedPath = attachment.StoredPath,
                        contentType = attachment.ContentType,
                        uploadedAtUtc = attachment.UploadedAtUtc,
                    }).ToList(),
                    submittedAtUtc = submittedAtUtc.ToString("O"),
                    submittedByAccountId = actor.AccountId,
                    reviewStatus = ModernizationProtocolVocabulary.ReviewStatusPending,
                    approvedAtUtc = (string?)null,
                    approvedByAccountId = (Guid?)null,
                    reviewNote = (string?)null,
                },
            }),
        });

        order.UpdatedAt = submittedAtUtc;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(Results.Ok(new
        {
            submissionId,
            kind = packageKindWire,
            filesCount = attachments.Count,
            fileName = primaryAttachment.FileName,
            submittedAtUtc = submittedAtUtc.ToString("O"),
            reviewStatus = ModernizationProtocolVocabulary.ReviewStatusPending,
        }));
    }

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static string ToWire(ModernizationProtocolSignedPackageKind packageKind)
        => packageKind == ModernizationProtocolSignedPackageKind.Photos
            ? ModernizationProtocolVocabulary.PackageKindPhotos
            : ModernizationProtocolVocabulary.PackageKindPdf;

    private static string ResolveDisplayFileName(
        OrdersDocumentUploadFile file,
        ModernizationProtocolSignedPackageKind packageKind,
        int index)
    {
        if (packageKind == ModernizationProtocolSignedPackageKind.Pdf)
            return OrdersV2FileStorageRules.SanitizePdfDisplayFileName(file.FileName, "signed-modernization-protocol.pdf");

        return OrdersV2FileStorageRules.SanitizeDisplayFileName(
            file.FileName,
            ResolveFallbackFileName(file, packageKind, index));
    }

    private static string ResolveFallbackFileName(
        OrdersDocumentUploadFile file,
        ModernizationProtocolSignedPackageKind packageKind,
        int index)
    {
        if (packageKind == ModernizationProtocolSignedPackageKind.Pdf)
            return "signed-modernization-protocol.pdf";

        var extension = string.Equals(file.ContentType?.Trim(), "image/png", StringComparison.OrdinalIgnoreCase)
            ? ".png"
            : ".jpg";
        return $"signed-modernization-protocol-{index + 1}{extension}";
    }

    private static OrdersUseCaseResult Validation(string code, string field, string message)
        => new OrdersUseCaseResult.Validation(Results.Json(new
        {
            code,
            fieldErrors = new[] { new { field, message } },
        }, statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult PayloadTooLarge(string code)
        => new OrdersUseCaseResult.PayloadTooLarge(Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status413PayloadTooLarge));

    private static OrdersUseCaseResult Forbidden(OrdersActorContext actor, string action)
        => new OrdersUseCaseResult.Forbidden(Results.Json(new
        {
            code = "PERMISSION_DENIED",
            fieldErrors = Array.Empty<object>(),
            actor = new { actor.AccountId, role = actor.RoleWire },
            resource = "orders",
            action,
        }, statusCode: StatusCodes.Status403Forbidden));

    private sealed record ModernizationProtocolStoredAttachment(
        string FileName,
        string StoredPath,
        string ContentType,
        string UploadedAtUtc);
}
