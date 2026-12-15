using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WarehousemanReceiptCommandHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    OrdersReadScopeService scopeService,
    WarehousemanTaskStateReader taskStateReader,
    WarehousemanReceiptGateReader receiptGateReader,
    OrderActionPushNotifier orderActionPushNotifier)
{
    private static readonly HashSet<string> AllowedSlotKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "front",
        "left",
        "right",
        "back",
        "nameplate",
    };

    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly WarehousemanTaskStateReader _taskStateReader = taskStateReader;
    private readonly WarehousemanReceiptGateReader _receiptGateReader = receiptGateReader;
    private readonly OrderActionPushNotifier _orderActionPushNotifier = orderActionPushNotifier;

    public async Task<OrdersUseCaseResult> SaveReceiptSlotContent(
        Guid orderId,
        Guid objectId,
        string slotKey,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(slotKey) || !AllowedSlotKeys.Contains(slotKey))
        {
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_REQUIRED_FIELD",
                        fieldErrors = new[] { new { field = "slotKey", message = "Supported: front, left, right, back, nameplate." } },
                    },
                    statusCode: StatusCodes.Status400BadRequest));
        }

        if (content is null)
            return ValidationRequired("content");

        if (contentLength is <= 0)
        {
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_REQUIRED_FIELD",
                        fieldErrors = new[] { new { field = "content", message = "Binary content must not be empty." } },
                    },
                    statusCode: StatusCodes.Status400BadRequest));
        }

        if (contentLength is > ForemanMediaLimits.MaxBytes)
        {
            return PayloadTooLarge();
        }

        var normalizedSlotKey = slotKey.Trim().ToLowerInvariant();
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Magazynier)
            return PermissionDenied(actor, "orders", "warehouseman-receipt-upload");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "warehouseman-receipt-upload");

        var summaryBeforeSave = await _taskStateReader.GetTaskSummary(orderId, actor.AccountId, ct);
        if (string.Equals(summaryBeforeSave.Status, "completed", StringComparison.Ordinal))
            return Conflict("WAREHOUSEMAN_TASK_ALREADY_COMPLETED_FOR_EDIT");
        if (string.Equals(summaryBeforeSave.Status, "cancelled", StringComparison.Ordinal))
            return Conflict("WAREHOUSEMAN_TASK_CANCELLED_FOR_EDIT");

        var warehouseObject = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.Id == objectId && x.TransportToWarehouse, ct);
        if (warehouseObject is null)
            return NotFound("ORDER_WAREHOUSE_OBJECT_NOT_FOUND");

        var warehouseReceiptGate = await _receiptGateReader.Load(orderId, objectId, ct);
        if (warehouseReceiptGate.Blockers.Contains("object_missing_on_store", StringComparer.Ordinal))
            return Conflict("WAREHOUSEMAN_RECEIPT_NOT_REQUIRED_FOR_MISSING_OBJECT");
        if (warehouseReceiptGate.Blockers.Contains("object_cancelled", StringComparer.Ordinal))
            return Conflict("WAREHOUSEMAN_RECEIPT_NOT_REQUIRED_FOR_CANCELLED_OBJECT");

        if (warehouseReceiptGate.Blockers.Contains("foreman_required_photos", StringComparer.Ordinal))
        {
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "WAREHOUSEMAN_RECEIPT_BLOCKED_BY_FOREMAN_INCOMPLETE_OBJECT",
                        fieldErrors = new[]
                        {
                            new
                            {
                                field = "objectId",
                                message = $"Missing required foreman shots: {string.Join(", ", warehouseReceiptGate.ForemanRequiredPhotos.MissingShotKeys)}.",
                            },
                        },
                    },
                    statusCode: StatusCodes.Status409Conflict));
        }

        if (!string.Equals(warehouseReceiptGate.Status, "ready", StringComparison.Ordinal))
            return Conflict("WAREHOUSEMAN_RECEIPT_NOT_READY");

        var previousSlot = await LoadLatestSlot(orderId, objectId, normalizedSlotKey, ct);
        var mediaId = $"warehouseman-receipt-{Guid.NewGuid():N}";
        var extension = ResolveFileExtension(contentType);
        var storedPath = _documentStorage.BuildStoredPath(
            orderId,
            OrdersV2FileStorageRules.ResolveWarehousemanReceiptStorageSubdirectory(objectId, normalizedSlotKey),
            $"{mediaId}{extension}");
        if (!_documentStorage.IsPathWithinRoot(storedPath))
            return NotFound("WAREHOUSEMAN_RECEIPT_SLOT_NOT_FOUND");

        await using var boundedContent = new BoundedReadStream(content, ForemanMediaLimits.MaxBytes);
        try
        {
            await _documentStorage.Save(storedPath, boundedContent, ct);
        }
        catch (PayloadTooLargeException)
        {
            await _documentStorage.TryDelete(storedPath, ct);
            return PayloadTooLarge();
        }

        if (boundedContent.TotalBytesRead <= 0)
        {
            await _documentStorage.TryDelete(storedPath, ct);
            return ValidationRequired("content");
        }

        if (!string.IsNullOrWhiteSpace(previousSlot?.StoredPath) && _documentStorage.IsPathWithinRoot(previousSlot.StoredPath))
        {
            await _documentStorage.TryDelete(previousSlot.StoredPath, ct);
        }

        var occurredAt = DateTimeOffset.UtcNow;
        var historyEntryId = Guid.NewGuid();
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = historyEntryId,
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "WarehousemanReceiptSlotSaved",
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = JsonSerializer.Serialize(new
            {
                mediaId,
                objectId,
                slotKey = normalizedSlotKey,
                storedPath,
                contentType = string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType.Trim(),
                size = boundedContent.TotalBytesRead,
                replacedMediaId = previousSlot?.MediaId,
                completedAt = occurredAt.ToString("O"),
            }),
        });

        await _db.SaveChangesAsync(ct);
        var summaryAfterSave = await _taskStateReader.GetTaskSummary(orderId, actor.AccountId, ct);
        if (!summaryBeforeSave.CanComplete && summaryAfterSave.CanComplete)
        {
            await _orderActionPushNotifier.NotifyWarehouseman(
                order,
                actor.AccountId,
                "WarehousemanTaskReadyToComplete",
                "Mozesz zakonczyc zadanie magazynowe",
                $"/tasks/{order.Id}/warehouseman-completed",
                historyEntryId.ToString("D"),
                data: null,
                ct);
        }

        return new OrdersUseCaseResult.Success(new
        {
            mediaId,
            slotKey = normalizedSlotKey,
            storedPath,
        });
    }

    public async Task<OrdersUseCaseResult> CompleteTask(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Magazynier)
            return PermissionDenied(actor, "orders", "warehouseman-task-complete");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "warehouseman-task-complete");

        var assignment = await _taskStateReader.GetCurrentAssignment(orderId, ct);
        if (assignment is null
            || !assignment.WarehouseTransportRequired
            || assignment.WarehousemanId != actor.AccountId)
        {
            return Conflict("WAREHOUSEMAN_TASK_NOT_READY");
        }

        var summary = await _taskStateReader.GetTaskSummary(orderId, actor.AccountId, ct);
        if (string.Equals(summary.Status, "completed", StringComparison.Ordinal))
            return new OrdersUseCaseResult.Success(null);
        if (string.Equals(summary.Status, "cancelled", StringComparison.Ordinal))
            return Conflict("WAREHOUSEMAN_TASK_CANCELLED");

        if (!summary.CanComplete)
            return Conflict("WAREHOUSEMAN_TASK_NOT_READY");

        var occurredAt = DateTimeOffset.UtcNow;
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "WarehousemanTaskCompleted",
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = JsonSerializer.Serialize(new
            {
                warehousemanId = actor.AccountId,
                completedAtUtc = occurredAt.ToString("O"),
                completedObjects = summary.CompletedObjects,
                totalObjects = summary.TotalObjects,
            }),
        });

        await _db.SaveChangesAsync(ct);
        return new OrdersUseCaseResult.Success(null);
    }

    public async Task<OrdersUseCaseResult> CancelTask(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders", "warehouseman-task-cancel");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "warehouseman-task-cancel");

        var assignment = await _taskStateReader.GetCurrentAssignment(orderId, ct);
        if (assignment is null
            || !assignment.WarehouseTransportRequired
            || !assignment.WarehousemanId.HasValue)
        {
            return Conflict("WAREHOUSEMAN_TASK_NOT_ASSIGNED");
        }

        if (!string.Equals(order.BusinessStatus, "Zamkniete", StringComparison.Ordinal))
            return Conflict("WAREHOUSEMAN_TASK_CANCEL_NOT_READY");

        var summary = await _taskStateReader.GetTaskSummary(orderId, assignment.WarehousemanId.Value, ct);
        if (string.Equals(summary.Status, "completed", StringComparison.Ordinal))
            return Conflict("WAREHOUSEMAN_TASK_ALREADY_COMPLETED");
        if (string.Equals(summary.Status, "cancelled", StringComparison.Ordinal))
            return new OrdersUseCaseResult.Success(null);

        var occurredAt = DateTimeOffset.UtcNow;
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = Guid.NewGuid(),
            OrderId = orderId,
            OccurredAt = occurredAt,
            EventType = "WarehousemanTaskCancelledByCoordinator",
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = JsonSerializer.Serialize(new
            {
                warehousemanId = assignment.WarehousemanId.Value,
                cancelledAtUtc = occurredAt.ToString("O"),
                completedObjects = summary.CompletedObjects,
                totalObjects = summary.TotalObjects,
            }),
        });

        await _db.SaveChangesAsync(ct);
        return new OrdersUseCaseResult.Success(null);
    }

    private async Task<ReceiptSlotPayload?> LoadLatestSlot(Guid orderId, Guid objectId, string slotKey, CancellationToken ct)
    {
        var payloads = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "WarehousemanReceiptSlotSaved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .Select(x => x.PayloadJson)
            .ToListAsync(ct);

        var payloadJson = payloads.FirstOrDefault(
            payload =>
                TryReadPayloadGuid(payload, "objectId") == objectId
                && string.Equals(TryReadPayloadString(payload, "slotKey"), slotKey, StringComparison.OrdinalIgnoreCase));

        if (payloadJson is null)
            return null;

        return new ReceiptSlotPayload(
            TryReadPayloadString(payloadJson, "mediaId"),
            TryReadPayloadString(payloadJson, "storedPath"),
            TryReadPayloadString(payloadJson, "contentType"),
            TryReadPayloadDateTimeOffset(payloadJson, "completedAt"));
    }

    private static OrdersUseCaseResult ValidationRequired(string fieldName)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field = fieldName, message = "Required." } },
                },
                statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult PayloadTooLarge()
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "PAYLOAD_TOO_LARGE",
                    fieldErrors = new[] { new { field = "content", message = $"Binary content must not exceed {ForemanMediaLimits.MaxBytes} bytes." } },
                },
                statusCode: StatusCodes.Status413PayloadTooLarge));

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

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
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status409Conflict));

    private static string ResolveFileExtension(string? contentType)
    {
        var normalized = contentType?.Trim().ToLowerInvariant() ?? string.Empty;
        if (normalized.Contains("jpeg") || normalized.Contains("jpg"))
            return ".jpg";
        if (normalized.Contains("png"))
            return ".png";
        return ".bin";
    }

    private static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String ? property.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static Guid? TryReadPayloadGuid(string? payloadJson, string propertyName)
    {
        var value = TryReadPayloadString(payloadJson, propertyName);
        return Guid.TryParse(value, out var parsed) ? parsed : null;
    }

    private static DateTimeOffset? TryReadPayloadDateTimeOffset(string? payloadJson, string propertyName)
    {
        var value = TryReadPayloadString(payloadJson, propertyName);
        return DateTimeOffset.TryParse(value, out var parsed) ? parsed : null;
    }

    private sealed record ReceiptSlotPayload(
        string? MediaId,
        string? StoredPath,
        string? ContentType,
        DateTimeOffset? CompletedAt);

    private sealed class PayloadTooLargeException : Exception;

    private sealed class BoundedReadStream(Stream inner, long maxBytes) : Stream
    {
        private readonly Stream _inner = inner;
        private readonly long _maxBytes = maxBytes;

        public long TotalBytesRead { get; private set; }

        public override bool CanRead => _inner.CanRead;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();

        public override long Position
        {
            get => throw new NotSupportedException();
            set => throw new NotSupportedException();
        }

        public override void Flush() => _inner.Flush();

        public override int Read(byte[] buffer, int offset, int count)
        {
            var read = _inner.Read(buffer, offset, count);
            TrackBytes(read);
            return read;
        }

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            var read = await _inner.ReadAsync(buffer, cancellationToken);
            TrackBytes(read);
            return read;
        }

        public override async Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken)
        {
            var read = await _inner.ReadAsync(buffer.AsMemory(offset, count), cancellationToken);
            TrackBytes(read);
            return read;
        }

        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            if (disposing)
                _inner.Dispose();

            base.Dispose(disposing);
        }

        public override async ValueTask DisposeAsync()
        {
            await _inner.DisposeAsync();
            await base.DisposeAsync();
        }

        private void TrackBytes(int read)
        {
            if (read <= 0)
                return;

            TotalBytesRead += read;
            if (TotalBytesRead > _maxBytes)
                throw new PayloadTooLargeException();
        }
    }
}
