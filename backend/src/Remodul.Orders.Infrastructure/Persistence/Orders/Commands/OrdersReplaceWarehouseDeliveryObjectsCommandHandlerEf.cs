using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersReplaceWarehouseDeliveryObjectsCommandHandlerEf(
    DbContext db,
    IOrderDetailsReadPort orderDetailsReadPort,
    OrdersReadScopeService scopeService)
{
    private const int StageLongTextMaxLength = 500;

    private readonly DbContext _db = db;
    private readonly IOrderDetailsReadPort _orderDetailsReadPort = orderDetailsReadPort;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> ReplaceWarehouseDeliveryObjects(
        Guid orderId,
        IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
        IReadOnlyList<OrderDisposalObject> disposalItems,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", "replace-warehouse-delivery-objects");

        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders", "replace-warehouse-delivery-objects");

        var persistenceItems = BuildPersistenceItems(items, disposalItems);
        var validationErrors = Validate(persistenceItems);
        if (validationErrors.Count > 0)
            return BadRequest("VALIDATION_REQUIRED_FIELD", validationErrors.ToArray());

        var replaceResult = await ReplaceWarehouseDeliveryObjects(order.Id, order.ContractorAccountId, persistenceItems, ct);
        if (replaceResult is not null)
            return replaceResult;

        var warehouseItems = persistenceItems
            .Where(item => item.TransportToWarehouse ?? true)
            .ToArray();

        AddHistory(order.Id, actor, "CoordinatorWarehouseDeliveryObjectsUpdated", new
        {
            warehouseDeliveryObjects = warehouseItems.Select((item, index) => new
            {
                item.ObjectId,
                item.Name,
                sequence = index,
                tag = OrdersClientWarehouseObjectRules.TagFor(transportToWarehouse: true),
                status = OrdersClientWarehouseObjectRules.StatusFor(transportToWarehouse: true),
            }).ToArray(),
        });

        AddHistory(order.Id, actor, "CoordinatorDisposalObjectsUpdated", new
        {
            disposalObjects = disposalItems.Select((item, index) => new
            {
                item.Name,
                item.Quantity,
                sequence = index,
            }).ToArray(),
        });

        order.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);

        return await _orderDetailsReadPort.GetOrder(orderId, actor, ct);
    }

    private static IReadOnlyList<OrderWarehouseDeliveryObjectInput> BuildPersistenceItems(
        IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
        IReadOnlyList<OrderDisposalObject> disposalItems)
    {
        if (disposalItems.Count == 0)
            return items;

        var result = new List<OrderWarehouseDeliveryObjectInput>(items);
        foreach (var disposalItem in disposalItems)
        {
            if (items.Any(item => (item.TransportToWarehouse ?? true) == false && IsSameName(item.Name, disposalItem.Name)))
                continue;

            if (disposalItem.Quantity == OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity)
            {
                result.Add(new OrderWarehouseDeliveryObjectInput(
                    null,
                    disposalItem.Name,
                    OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity,
                    TransportToWarehouse: false));
                continue;
            }

            for (var index = 1; index <= disposalItem.Quantity; index++)
            {
                result.Add(new OrderWarehouseDeliveryObjectInput(
                    null,
                    $"{disposalItem.Name} {index}/{disposalItem.Quantity}",
                    OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity,
                    TransportToWarehouse: false));
            }
        }

        return result;
    }

    private async Task<OrdersUseCaseResult?> ReplaceWarehouseDeliveryObjects(
        Guid orderId,
        Guid contractorAccountId,
        IReadOnlyList<OrderWarehouseDeliveryObjectInput> items,
        CancellationToken ct)
    {
        var existingObjects = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId)
            .ToListAsync(ct);

        var existingById = existingObjects.ToDictionary(x => x.Id);
        var payloadIds = items
            .Where(x => x.ObjectId.HasValue)
            .Select(x => x.ObjectId!.Value)
            .Distinct()
            .ToList();

        if (payloadIds.Any(id => !existingById.ContainsKey(id)))
            return BadRequest("VALIDATION_REQUIRED_FIELD", ("warehouseDeliveryObjects", "Invalid objectId value."));

        var keptObjectIds = new HashSet<Guid>();
        for (var index = 0; index < items.Count; index++)
        {
            var item = items[index];
            var transportToWarehouse = item.TransportToWarehouse ?? true;
            if (item.ObjectId.HasValue && existingById.TryGetValue(item.ObjectId.Value, out var existingEntity))
            {
                existingEntity.Name = item.Name;
                existingEntity.TransportToWarehouse = transportToWarehouse;
                existingEntity.Tag = OrdersClientWarehouseObjectRules.TagFor(transportToWarehouse);
                existingEntity.Status = OrdersClientWarehouseObjectRules.StatusFor(transportToWarehouse);
                existingEntity.Sequence = index;
                existingEntity.UpdatedAt = DateTimeOffset.UtcNow;
                keptObjectIds.Add(existingEntity.Id);
                continue;
            }

            var newEntity = new OrderV2WarehouseDeliveryObjectEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                ContractorAccountId = contractorAccountId,
                Name = item.Name,
                Tag = OrdersClientWarehouseObjectRules.TagFor(transportToWarehouse),
                Status = OrdersClientWarehouseObjectRules.StatusFor(transportToWarehouse),
                TransportToWarehouse = transportToWarehouse,
                Sequence = index,
                CreatedAt = DateTimeOffset.UtcNow,
                CreatedByRole = "specialist",
            };
            _db.Set<OrderV2WarehouseDeliveryObjectEntity>().Add(newEntity);
            keptObjectIds.Add(newEntity.Id);
        }

        foreach (var existingEntity in existingObjects.Where(x => !keptObjectIds.Contains(x.Id)))
        {
            _db.Set<OrderV2WarehouseDeliveryObjectEntity>().Remove(existingEntity);
        }

        return null;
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

    private static List<(string Field, string Message)> Validate(IReadOnlyList<OrderWarehouseDeliveryObjectInput> items)
    {
        var errors = new List<(string Field, string Message)>();
        for (var index = 0; index < items.Count; index++)
        {
            var item = items[index];
            if (string.IsNullOrWhiteSpace(item.Name))
                continue;

            if (item.Name.Length > StageLongTextMaxLength)
                errors.Add(($"warehouseDeliveryObjects[{index}].name", $"Maximum length is {StageLongTextMaxLength}."));
        }

        return errors;
    }

    private static bool IsSameName(string left, string right)
        => string.Equals(left, right, StringComparison.OrdinalIgnoreCase);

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

    private static OrdersUseCaseResult BadRequest(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(error => new { field = error.Field, message = error.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));
}
