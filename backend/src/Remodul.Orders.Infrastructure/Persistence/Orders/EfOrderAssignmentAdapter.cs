using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderAssignmentAdapter(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IOrdersRealtimePublisher ordersRealtimePublisher,
    OrdersRealtimeNotificationFactory ordersRealtimeNotificationFactory,
    ILogger<EfOrderAssignmentAdapter> logger)
    : IOrderAssignmentPort
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IOrdersRealtimePublisher _ordersRealtimePublisher = ordersRealtimePublisher;
    private readonly OrdersRealtimeNotificationFactory _ordersRealtimeNotificationFactory = ordersRealtimeNotificationFactory;
    private readonly ILogger<EfOrderAssignmentAdapter> _logger = logger;

    public async Task<OrdersUseCaseResult> AssignSubcontractor(
        Guid orderId,
        Guid subcontractorId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders", "assign-subcontractor");

        if (order.ContractorAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders", "assign-subcontractor");

        if (subcontractorId == Guid.Empty)
            return Validation("subcontractorId", "Required.");

        var subcontractorExists = await _db.Set<OrderV2SubcontractorEntity>().AsNoTracking().AnyAsync(
            x => x.Id == subcontractorId
                 && x.ContractorAccountId == actor.TenantAccountId
                 && x.IsActive,
            ct);
        if (!subcontractorExists)
            return TenantScopeViolation(actor, "orders", "assign-subcontractor");

        var assignment = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.ContractorAccountId == actor.TenantAccountId, ct);

        if (assignment is null)
        {
            _db.Set<OrderV2SubcontractorAssignmentEntity>().Add(new OrderV2SubcontractorAssignmentEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                ContractorAccountId = actor.TenantAccountId,
                SubcontractorId = subcontractorId,
                AssignedAt = DateTimeOffset.UtcNow,
                CrewStatus = OrderCrewStatusMapper.ToWire(OrderCrewStatus.Pending),
                CrewCompletedAt = null,
            });
        }
        else
        {
            assignment.SubcontractorId = subcontractorId;
            assignment.AssignedAt = DateTimeOffset.UtcNow;
            assignment.CrewStatus = OrderCrewStatusMapper.ToWire(OrderCrewStatus.Pending);
            assignment.CrewCompletedAt = null;
        }

        await UpsertMobileAssignment(orderId, actor.TenantAccountId, "Subcontractor", subcontractorId, null, ct);

        var estimatedAmount = await ResolveLatestCoordinatorEstimatedAmount(orderId, ct);
        AddHistory(orderId, actor, "SubcontractorAssigned", new { subcontractorId });
        AddHistory(orderId, actor, "CoordinatorDataCollectionUpdated", new
        {
            subcontractorId,
            delegated = true,
            estimatedAmount,
            foreman = string.Empty,
            workers = string.Empty,
            foremanWorkerId = (Guid?)null,
            workerIds = Array.Empty<Guid>(),
        });

        await _db.SaveChangesAsync(ct);
        await PublishWorkflowChanged(orderId, ct);
        return new OrdersUseCaseResult.Success(new { });
    }

    public async Task<OrdersUseCaseResult> RevokeSubcontractorAssignment(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders", "revoke-subcontractor");

        if (order.ContractorAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders", "revoke-subcontractor");

        var assignment = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.ContractorAccountId == actor.TenantAccountId, ct);

        if (assignment is null)
            return NotFound("ORDER_ASSIGNMENT_NOT_FOUND");

        var estimatedAmount = await ResolveLatestCoordinatorEstimatedAmount(orderId, ct);
        _db.Set<OrderV2SubcontractorAssignmentEntity>().Remove(assignment);
        var mobileAssignment = await _db.Set<OrderV2MobileAssignmentEntity>()
            .SingleOrDefaultAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == actor.TenantAccountId
                     && x.AssignmentType == "Subcontractor",
                ct);
        if (mobileAssignment is not null)
            _db.Set<OrderV2MobileAssignmentEntity>().Remove(mobileAssignment);
        AddHistory(orderId, actor, "SubcontractorAssignmentRevoked");
        AddHistory(orderId, actor, "CoordinatorDataCollectionUpdated", new
        {
            subcontractorId = (Guid?)null,
            delegated = false,
            estimatedAmount,
            foreman = string.Empty,
            workers = string.Empty,
            foremanWorkerId = (Guid?)null,
            workerIds = Array.Empty<Guid>(),
        });

        await _db.SaveChangesAsync(ct);
        await PublishWorkflowChanged(orderId, ct);
        return new OrdersUseCaseResult.Success(new { });
    }

    public async Task<OrdersUseCaseResult> CompleteCrewBySubcontractor(
        Guid orderId,
        Guid foremanWorkerId,
        IReadOnlyList<Guid>? workerIds,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (actor.Role != OrdersRole.Podwykonawca)
            return PermissionDenied(actor, "orders", "confirm-crew-completeness");

        if (order.ContractorAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders", "confirm-crew-completeness");

        var subcontractor = await ResolveCurrentSubcontractor(actor, ct);
        if (subcontractor is null)
            return PermissionDenied(actor, "orders", "confirm-crew-completeness");

        var assignment = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .SingleOrDefaultAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == actor.TenantAccountId
                     && x.SubcontractorId == subcontractor.Id,
                ct);

        if (assignment is null)
            return NotFound("ORDER_ASSIGNMENT_NOT_FOUND");

        var requestedWorkerIds = workerIds ?? [];
        if (foremanWorkerId == Guid.Empty || requestedWorkerIds.Count == 0)
            return ValidationCrewRequired([
                ("foremanWorkerId", "Required."),
                ("workerIds", "At least one worker is required."),
            ]);

        var distinctWorkerIds = requestedWorkerIds.Distinct().ToList();
        if (!distinctWorkerIds.Contains(foremanWorkerId))
            return ValidationCrewRequired([("foremanWorkerId", "Foreman must be part of selected workers.")]);

        var validWorkers = await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x =>
                x.ContractorAccountId == actor.TenantAccountId
                && x.SubcontractorId == assignment.SubcontractorId
                && x.IsActive
                && distinctWorkerIds.Contains(x.Id))
            .Select(x => new
            {
                x.Id,
                x.FirstName,
                x.LastName,
            })
            .ToListAsync(ct);

        if (validWorkers.Count != distinctWorkerIds.Count || !validWorkers.Any(x => x.Id == foremanWorkerId))
            return ValidationCrewRequired([("workerIds", "Selected workers are invalid for this subcontractor assignment.")]);

        var validWorkerNamesById = validWorkers.ToDictionary(
            x => x.Id,
            x => $"{x.FirstName} {x.LastName}".Trim());

        var foremanName = validWorkerNamesById.TryGetValue(foremanWorkerId, out var resolvedForemanName)
            ? resolvedForemanName
            : string.Empty;
        var workerNames = distinctWorkerIds
            .Select(workerId => validWorkerNamesById.TryGetValue(workerId, out var name) ? name : workerId.ToString())
            .ToList();

        assignment.CrewStatus = OrderCrewStatusMapper.ToWire(OrderCrewStatus.Completed);
        assignment.CrewCompletedAt = DateTimeOffset.UtcNow;

        AddHistory(orderId, actor, "CrewCompletedBySubcontractor", new
        {
            foremanWorkerId,
            workerIds = distinctWorkerIds,
            foremanName,
            workerNames,
        });

        await _db.SaveChangesAsync(ct);
        await PublishWorkflowChanged(orderId, ct);
        return new OrdersUseCaseResult.Success(new { });
    }

    private async Task PublishWorkflowChanged(Guid orderId, CancellationToken ct)
    {
        try
        {
            var notification = await _ordersRealtimeNotificationFactory.CreateWorkflowChanged(orderId, ct);
            await _ordersRealtimePublisher.PublishOrderChanged(notification, ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to publish realtime {ChangeKind} update for order {OrderId}.", OrdersRealtimeChangeKinds.Workflow, orderId);
        }
    }

    private async Task<string> ResolveLatestCoordinatorEstimatedAmount(Guid orderId, CancellationToken ct)
    {
        var coordinatorEntry = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

        var payload = OrdersV2PayloadRules.ParsePayload(coordinatorEntry?.PayloadJson);
        return OrdersV2PayloadRules.ReadPayloadString(payload, "estimatedAmount");
    }

    private async Task UpsertMobileAssignment(
        Guid orderId,
        Guid contractorAccountId,
        string assignmentType,
        Guid? subcontractorId,
        Guid? workerId,
        CancellationToken ct)
    {
        var existing = await _db.Set<OrderV2MobileAssignmentEntity>()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId, ct);

        if (existing is null)
        {
            _db.Set<OrderV2MobileAssignmentEntity>().Add(new OrderV2MobileAssignmentEntity
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                ContractorAccountId = contractorAccountId,
                AssignmentType = assignmentType,
                SubcontractorId = subcontractorId,
                WorkerId = workerId,
                AssignedAt = DateTimeOffset.UtcNow,
            });
            return;
        }

        existing.AssignmentType = assignmentType;
        existing.SubcontractorId = subcontractorId;
        existing.WorkerId = workerId;
        existing.AssignedAt = DateTimeOffset.UtcNow;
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
            PayloadJson = payload is null ? null : JsonSerializer.Serialize(payload),
        });
    }

    private async Task<OrderV2SubcontractorEntity?> ResolveCurrentSubcontractor(OrdersActorContext actor, CancellationToken ct)
    {
        var byAccountIdMatch = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.ContractorAccountId == actor.TenantAccountId
                     && x.AccountId == actor.AccountId
                     && x.IsActive,
                ct);
        if (byAccountIdMatch is not null)
            return byAccountIdMatch;

        var account = await _iamOrdersAccountManagementPort.GetById(actor.AccountId, ct);
        if (account is null)
            return null;

        var normalizedLogin = account.Login.Trim().ToLowerInvariant();
        var byLoginMatch = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.ContractorAccountId == actor.TenantAccountId
                     && x.Email == normalizedLogin
                     && x.IsActive,
                ct);

        if (byLoginMatch is not null)
            return byLoginMatch;

        var activeInTenant = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == actor.TenantAccountId && x.IsActive)
            .OrderBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .Take(2)
            .ToListAsync(ct);

        return activeInTenant.Count == 1 ? activeInTenant[0] : null;
    }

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

    private static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field, message } },
                },
                statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult ValidationCrewRequired(IEnumerable<(string Field, string Message)> fieldErrors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_CREW_REQUIRED",
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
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
