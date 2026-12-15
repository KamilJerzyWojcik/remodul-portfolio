using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersUploadTechnicalPdfCommandHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    IOrderDetailsReadPort orderDetailsReadPort,
    OrdersReadScopeService scopeService)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly IOrderDetailsReadPort _orderDetailsReadPort = orderDetailsReadPort;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> UploadTechnicalPdf(
        Guid orderId,
        string technology,
        OrdersDocumentUpload upload,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (!OrdersV2FileStorageRules.TryResolveTechnicalPdfField(technology, out var fieldName, out var fallbackFileName))
            return BadRequest("VALIDATION_REQUIRED_FIELD", ("technology", "Supported values: old, new."));

        if (actor.Role != OrdersRole.Specjalista)
        {
            return new OrdersUseCaseResult.Forbidden(
                Results.Json(
                    new
                    {
                        code = "PERMISSION_DENIED",
                        fieldErrors = new[]
                        {
                            new { field = "resource", message = "orders" },
                            new { field = "action", message = "upload-technical-pdf" },
                            new { field = "role", message = actor.RoleWire },
                        },
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "upload-technical-pdf");

        if (order.FormStage != "ZbieranieInformacji")
            return Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");

        var file = upload.Files.FirstOrDefault();
        if (file is null || file.Length <= 0)
            return BadRequest("VALIDATION_REQUIRED_FIELD", ("file", "Required."));

        if (file.Length > OrdersDocumentUploadLimits.MaxFileBytes)
            return BadRequest("VALIDATION_FILE_TOO_LARGE", ("file", $"Maximum size is {OrdersDocumentUploadLimits.MaxFileBytes} bytes."));

        var extension = Path.GetExtension(file.FileName);
        if (!string.Equals(extension, ".pdf", StringComparison.OrdinalIgnoreCase))
            return BadRequest("VALIDATION_FILE_FORMAT", ("file", "Only PDF is allowed."));

        var contentType = file.ContentType?.Trim() ?? string.Empty;
        var knownPdfContentType = string.Equals(contentType, "application/pdf", StringComparison.OrdinalIgnoreCase)
            || string.Equals(contentType, "application/x-pdf", StringComparison.OrdinalIgnoreCase)
            || string.Equals(contentType, "application/octet-stream", StringComparison.OrdinalIgnoreCase);
        if (!knownPdfContentType)
            return BadRequest("VALIDATION_FILE_FORMAT", ("file", "Only PDF is allowed."));

        var safeFileName = OrdersV2FileStorageRules.BuildTimestampedPdfStorageFileName(file.FileName, fallbackFileName);
        var displayFileName = OrdersV2FileStorageRules.SanitizePdfDisplayFileName(file.FileName, fallbackFileName);
        var storedPath = _documentStorage.BuildStoredPath(order.Id, subdirectory: null, safeFileName);

        var latestTechnicalEntry = await GetLatestHistoryEntry(order.Id, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(latestTechnicalEntry?.PayloadJson);
        var previousStoredPath = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, fieldName);
        if (!string.IsNullOrWhiteSpace(previousStoredPath)
            && !string.Equals(previousStoredPath, storedPath, StringComparison.OrdinalIgnoreCase))
        {
            if (IsHttpOrHttpsUrl(previousStoredPath))
            {
                // Stage data can contain a pre-upload URL. There is no local file to delete in that case.
            }
            else if (!_documentStorage.IsPathWithinRoot(previousStoredPath))
            {
                return Conflict("VALIDATION_FILE_PATH_NOT_ALLOWED");
            }
            else if (await _documentStorage.Exists(previousStoredPath, ct))
            {
                var deleted = await _documentStorage.TryDelete(previousStoredPath, ct);
                if (!deleted)
                    return Conflict("VALIDATION_WORK_DOCUMENTATION_REPLACE_FAILED");
            }
        }

        await using (var source = file.OpenReadStream())
        {
            await _documentStorage.Save(storedPath, source, ct);
        }

        AddHistory(order.Id, actor, "TechnicalDataUpdated", new
        {
            activityDescription = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "activityDescription"),
            keysLocation = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "keysLocation"),
            oldTechnologyPdf = fieldName == "oldTechnologyPdf" ? storedPath : OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "oldTechnologyPdf"),
            oldTechnologyPdfFileName = fieldName == "oldTechnologyPdf"
                ? displayFileName
                : OrdersV2FileStorageRules.ResolveTechnicalPdfFileName(technicalPayload, "oldTechnologyPdf", OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "oldTechnologyPdf")),
            newTechnologyPdf = fieldName == "newTechnologyPdf" ? storedPath : OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "newTechnologyPdf"),
            newTechnologyPdfFileName = fieldName == "newTechnologyPdf"
                ? displayFileName
                : OrdersV2FileStorageRules.ResolveTechnicalPdfFileName(technicalPayload, "newTechnologyPdf", OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "newTechnologyPdf")),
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
            additionalTechnicalAttachments = OrdersV2PayloadRules.BuildTechnicalAdditionalAttachmentsArray(
                OrdersV2PayloadRules.ReadTechnicalAdditionalAttachments(technicalPayload)),
            additionalInformation = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "additionalInformation"),
        });

        order.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);

        return await _orderDetailsReadPort.GetOrder(orderId, actor, ct);
    }

    private void AddHistory(Guid orderId, OrdersActorContext actor, string eventType, object? payload = null)
    {
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = eventType,
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = payload is null ? null : System.Text.Json.JsonSerializer.Serialize(payload),
        });
    }

    private async Task<OrderV2HistoryEntryEntity?> GetLatestHistoryEntry(Guid orderId, string eventType, CancellationToken ct)
        => await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

    private static bool IsHttpOrHttpsUrl(string value)
        => Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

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
