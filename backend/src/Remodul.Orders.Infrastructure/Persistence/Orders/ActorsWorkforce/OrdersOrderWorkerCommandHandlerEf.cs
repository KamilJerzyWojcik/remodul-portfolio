using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersOrderWorkerCommandHandlerEf(
    DbContext db,
    OrdersCurrentSubcontractorResolverEf currentSubcontractorResolver)
{
    private readonly DbContext _db = db;
    private readonly OrdersCurrentSubcontractorResolverEf _currentSubcontractorResolver = currentSubcontractorResolver;

    public async Task<OrdersUseCaseResult> CreateOrderWorker(Guid orderId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Podwykonawca)
            return PermissionDenied(actor, "orders.workers", "create");

        var subcontractor = await _currentSubcontractorResolver.ResolveCurrentSubcontractor(actor, ct);
        if (subcontractor is null)
            return PermissionDenied(actor, "orders.workers", "create");

        var order = await _db.Set<OrderV2OrderEntity>().AsNoTracking().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        var inScope = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == actor.TenantAccountId
                     && x.SubcontractorId == subcontractor.Id,
                ct);
        if (!inScope)
            return TenantScopeViolation(actor, "orders.workers", "create");

        var assignment = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.ContractorAccountId == actor.TenantAccountId, ct);
        if (assignment is null)
            return NotFound("ORDER_ASSIGNMENT_NOT_FOUND");

        var validationErrors = OrdersV2ValidationRules.ValidateWorkerRequest(firstName, lastName, phone, email);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var duplicateExists = await _db.Set<OrderV2WorkerEntity>().AsNoTracking().AnyAsync(
            x => x.ContractorAccountId == actor.TenantAccountId
                 && x.SubcontractorId == assignment.SubcontractorId
                 && x.Email == normalizedEmail,
            ct);
        if (duplicateExists)
            return Conflict("VALIDATION_WORKER_EMAIL_DUPLICATE");

        var worker = new OrderV2WorkerEntity
        {
            Id = Guid.NewGuid(),
            SubcontractorId = assignment.SubcontractorId,
            ContractorAccountId = actor.TenantAccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = normalizedEmail,
            PasswordHash = null,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        };

        _db.Set<OrderV2WorkerEntity>().Add(worker);
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(
            Results.Created(
                $"/api/orders-v2/workers/{worker.Id}",
                new
                {
                    WorkerId = worker.Id,
                    worker.SubcontractorId,
                    worker.FirstName,
                    worker.LastName,
                    worker.Phone,
                    worker.Email,
                    worker.IsActive,
                }));
    }

    private static OrdersUseCaseResult Validation(IEnumerable<(string Field, string Message)> errors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = errors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status400BadRequest));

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

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));
}
