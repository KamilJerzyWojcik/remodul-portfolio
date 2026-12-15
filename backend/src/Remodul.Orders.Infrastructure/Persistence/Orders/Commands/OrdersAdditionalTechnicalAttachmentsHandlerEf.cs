using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersAdditionalTechnicalAttachmentsHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    IOrderDetailsReadPort orderDetailsReadPort,
    OrdersReadScopeService scopeService)
{
    private const string StorageSubdirectory = "technical-evidence/additional";
    private const string FallbackFileName = "technical-additional.pdf";

    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly IOrderDetailsReadPort _orderDetailsReadPort = orderDetailsReadPort;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> Upload(
        Guid orderId,
        OrdersDocumentUpload upload,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var gate = await ResolveSpecialistWriteGate(orderId, actor, "upload-additional-technical-attachment", ct);
        if (gate.Result is not null)
            return gate.Result;

        var file = upload.Files.FirstOrDefault();
        var validation = ValidateUpload(file);
        if (validation is not null)
            return validation;

        var order = gate.Order!;
        var latestTechnicalEntry = await GetLatestHistoryEntry(order.Id, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(latestTechnicalEntry?.PayloadJson);
        var attachments = OrdersV2PayloadRules.ReadTechnicalAdditionalAttachments(technicalPayload);
        if (attachments.Count >= OrdersDocumentUploadLimits.MaxTechnicalAdditionalAttachments)
        {
            return BadRequest(
                "VALIDATION_FILE_LIMIT",
                ("file", $"Maximum files count is {OrdersDocumentUploadLimits.MaxTechnicalAdditionalAttachments}."));
        }

        var acceptedContentType = ResolveAcceptedContentType(file!);
        var fallbackFileName = ResolveFallbackFileName(acceptedContentType);
        var safeFileName = OrdersV2FileStorageRules.BuildTimestampedStorageFileName(file!.FileName, fallbackFileName);
        var displayFileName = OrdersV2FileStorageRules.SanitizeDisplayFileName(file.FileName, fallbackFileName);
        var storedPath = _documentStorage.BuildStoredPath(order.Id, StorageSubdirectory, safeFileName);

        await using (var source = file.OpenReadStream())
        {
            await _documentStorage.Save(storedPath, source, ct);
        }

        attachments.Add(new OrdersV2PayloadRules.TechnicalAdditionalAttachment(
            Guid.NewGuid(),
            displayFileName,
            storedPath,
            acceptedContentType,
            file.Length,
            DateTimeOffset.UtcNow.ToString("O")));

        AddHistory(order.Id, actor, BuildTechnicalPayload(technicalPayload, attachments));
        order.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);

        return await _orderDetailsReadPort.GetOrder(orderId, actor, ct);
    }

    public async Task<OrdersUseCaseResult> Download(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "download-additional-technical-attachment");

        var technicalEntry = await GetLatestHistoryEntry(order.Id, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
        var attachment = OrdersV2PayloadRules.ReadTechnicalAdditionalAttachments(technicalPayload)
            .SingleOrDefault(item => item.AttachmentId == attachmentId);
        if (attachment is null || string.IsNullOrWhiteSpace(attachment.StoredPath))
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        var pathValidation = await ValidateReadableLocalPath(order.Id, attachment.StoredPath, ct);
        if (pathValidation is not null)
            return pathValidation;

        var stream = await _documentStorage.OpenRead(attachment.StoredPath, ct);
        if (stream is null)
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        var contentType = string.IsNullOrWhiteSpace(attachment.ContentType)
            ? ResolveContentTypeFromExtension(attachment.StoredPath)
            : attachment.ContentType;
        return new OrdersUseCaseResult.Success(Results.File(stream, contentType, attachment.FileName));
    }

    public async Task<OrdersUseCaseResult> Delete(Guid orderId, Guid attachmentId, OrdersActorContext actor, CancellationToken ct)
    {
        var gate = await ResolveSpecialistWriteGate(orderId, actor, "delete-additional-technical-attachment", ct);
        if (gate.Result is not null)
            return gate.Result;

        var order = gate.Order!;
        var technicalEntry = await GetLatestHistoryEntry(order.Id, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
        var attachments = OrdersV2PayloadRules.ReadTechnicalAdditionalAttachments(technicalPayload);
        var attachment = attachments.SingleOrDefault(item => item.AttachmentId == attachmentId);
        if (attachment is null)
            return NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");

        var deleteResult = await DeleteLocalFile(order.Id, attachment.StoredPath, ct);
        if (deleteResult is not null)
            return deleteResult;

        attachments.Remove(attachment);
        AddHistory(order.Id, actor, BuildTechnicalPayload(technicalPayload, attachments));
        order.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);

        return await _orderDetailsReadPort.GetOrder(orderId, actor, ct);
    }

    private async Task<(OrderV2OrderEntity? Order, OrdersUseCaseResult? Result)> ResolveSpecialistWriteGate(
        Guid orderId,
        OrdersActorContext actor,
        string action,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
        {
            return (null, new OrdersUseCaseResult.Forbidden(
                Results.Json(
                    new
                    {
                        code = "PERMISSION_DENIED",
                        fieldErrors = new[]
                        {
                            new { field = "resource", message = "orders" },
                            new { field = "action", message = action },
                            new { field = "role", message = actor.RoleWire },
                        },
                    },
                    statusCode: StatusCodes.Status403Forbidden)));
        }

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return (null, NotFound("ORDER_NOT_FOUND"));

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return (null, TenantScopeViolation(actor, "orders", action));

        if (order.FormStage != "ZbieranieInformacji")
            return (null, Conflict("VALIDATION_TRANSITION_NOT_ALLOWED"));

        return (order, null);
    }

    private static OrdersUseCaseResult? ValidateUpload(OrdersDocumentUploadFile? file)
    {
        if (file is null || file.Length <= 0)
            return BadRequest("VALIDATION_REQUIRED_FIELD", ("file", "Required."));

        if (file.Length > OrdersDocumentUploadLimits.MaxFileBytes)
            return BadRequest("VALIDATION_FILE_TOO_LARGE", ("file", $"Maximum size is {OrdersDocumentUploadLimits.MaxFileBytes} bytes."));

        return IsAllowedFile(file)
            ? null
            : BadRequest("VALIDATION_FILE_FORMAT", ("file", "Only PDF, JPG, or PNG is allowed."));
    }

    private static bool IsAllowedFile(OrdersDocumentUploadFile file)
    {
        var extension = Path.GetExtension(file.FileName);
        var contentType = file.ContentType?.Trim() ?? string.Empty;

        return (string.Equals(extension, ".pdf", StringComparison.OrdinalIgnoreCase)
                && string.Equals(contentType, "application/pdf", StringComparison.OrdinalIgnoreCase))
            || ((string.Equals(extension, ".jpg", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(extension, ".jpeg", StringComparison.OrdinalIgnoreCase))
                && string.Equals(contentType, "image/jpeg", StringComparison.OrdinalIgnoreCase))
            || (string.Equals(extension, ".png", StringComparison.OrdinalIgnoreCase)
                && string.Equals(contentType, "image/png", StringComparison.OrdinalIgnoreCase));
    }

    private static string ResolveAcceptedContentType(OrdersDocumentUploadFile file)
    {
        var extension = Path.GetExtension(file.FileName);
        if (string.Equals(extension, ".png", StringComparison.OrdinalIgnoreCase))
            return "image/png";
        if (string.Equals(extension, ".jpg", StringComparison.OrdinalIgnoreCase)
            || string.Equals(extension, ".jpeg", StringComparison.OrdinalIgnoreCase))
            return "image/jpeg";
        return "application/pdf";
    }

    private static string ResolveFallbackFileName(string contentType)
        => contentType switch
        {
            "image/jpeg" => "technical-additional.jpg",
            "image/png" => "technical-additional.png",
            _ => FallbackFileName,
        };

    private static string ResolveContentTypeFromExtension(string storedPath)
    {
        var extension = Path.GetExtension(storedPath);
        if (string.Equals(extension, ".png", StringComparison.OrdinalIgnoreCase))
            return "image/png";
        if (string.Equals(extension, ".jpg", StringComparison.OrdinalIgnoreCase)
            || string.Equals(extension, ".jpeg", StringComparison.OrdinalIgnoreCase))
            return "image/jpeg";
        return "application/pdf";
    }

    private async Task<OrdersUseCaseResult?> ValidateReadableLocalPath(Guid orderId, string storedPath, CancellationToken ct)
    {
        if (!_documentStorage.IsPathWithinRoot(storedPath) || !IsPathWithinOrderRoot(orderId, storedPath))
            return Conflict("VALIDATION_FILE_PATH_NOT_ALLOWED");

        return await _documentStorage.Exists(storedPath, ct)
            ? null
            : NotFound("ORDER_WORK_DOCUMENTATION_NOT_FOUND");
    }

    private async Task<OrdersUseCaseResult?> DeleteLocalFile(Guid orderId, string storedPath, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(storedPath))
            return null;

        if (!_documentStorage.IsPathWithinRoot(storedPath) || !IsPathWithinOrderRoot(orderId, storedPath))
            return Conflict("VALIDATION_FILE_PATH_NOT_ALLOWED");

        if (!await _documentStorage.Exists(storedPath, ct))
            return null;

        var deleted = await _documentStorage.TryDelete(storedPath, ct);
        return deleted ? null : Conflict("VALIDATION_WORK_DOCUMENTATION_REPLACE_FAILED");
    }

    private bool IsPathWithinOrderRoot(Guid orderId, string storedPath)
    {
        var markerPath = _documentStorage.BuildStoredPath(orderId, subdirectory: null, "__root_marker__.tmp");
        var orderRoot = Path.GetDirectoryName(markerPath);
        return !string.IsNullOrWhiteSpace(orderRoot)
            && OrdersV2FileStorageRules.IsPathWithinRoot(storedPath, orderRoot);
    }

    private static object BuildTechnicalPayload(
        System.Text.Json.Nodes.JsonObject? technicalPayload,
        IReadOnlyList<OrdersV2PayloadRules.TechnicalAdditionalAttachment> attachments)
        => new
        {
            activityDescription = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "activityDescription"),
            keysLocation = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "keysLocation"),
            oldTechnologyPdf = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "oldTechnologyPdf"),
            oldTechnologyPdfFileName = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "oldTechnologyPdfFileName"),
            newTechnologyPdf = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "newTechnologyPdf"),
            newTechnologyPdfFileName = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "newTechnologyPdfFileName"),
            workGuidelines = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "workGuidelines"),
            copperInstallationScope = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "copperInstallationScope"),
            aggregatesLocation = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocation"),
            aggregatesLocationAttachmentStoredPath = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocationAttachmentStoredPath"),
            aggregatesLocationAttachmentFileName = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocationAttachmentFileName"),
            aggregatesLocationAttachmentContentType = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocationAttachmentContentType"),
            crewWorkLimitations = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "crewWorkLimitations"),
            itemsToTake = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "itemsToTake"),
            warehouseTransportRequired = OrdersV2PayloadRules.ReadPayloadBool(technicalPayload, "warehouseTransportRequired"),
            itemsToWarehouse = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "itemsToWarehouse"),
            warehousemanId = OrdersV2PayloadRules.ReadPayloadGuid(technicalPayload, "warehousemanId"),
            warehousemanName = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "warehousemanName"),
            warehouseRequestedObjects = OrdersV2PayloadRules.ReadWarehouseRequestedObjects(technicalPayload)
                .Select(item => new { name = item.Name, quantity = item.Quantity, transportToWarehouse = item.TransportToWarehouse })
                .ToArray(),
            additionalTechnicalAttachments = OrdersV2PayloadRules.BuildTechnicalAdditionalAttachmentsArray(attachments),
            additionalInformation = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "additionalInformation"),
        };

    private void AddHistory(Guid orderId, OrdersActorContext actor, object payload)
    {
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = "TechnicalDataUpdated",
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = System.Text.Json.JsonSerializer.Serialize(payload),
        });
    }

    private async Task<OrderV2HistoryEntryEntity?> GetLatestHistoryEntry(Guid orderId, string eventType, CancellationToken ct)
        => await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult BadRequest(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status400BadRequest));
}
