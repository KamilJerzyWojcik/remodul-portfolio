using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersWorkforceReadAdapter(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
    : IOrdersWorkforceQueryPort
{
    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<OrdersUseCaseResult> ListWorkers(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied();

        var query = _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == actor.TenantAccountId && x.SubcontractorId == null);

        if (includeInactive != true)
            query = query.Where(x => x.IsActive);

        var workers = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ThenBy(x => x.Email)
            .Select(x => new
            {
                WorkerId = x.Id,
                x.SubcontractorId,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive,
            })
            .ToListAsync(ct);

        return new OrdersUseCaseResult.Success(workers);
    }

    public async Task<OrdersUseCaseResult> ListOwnWorkers(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Podwykonawca)
            return PermissionDenied();

        var subcontractor = await ResolveCurrentSubcontractor(actor, ct);
        if (subcontractor is null)
            return PermissionDenied();

        var query = _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == actor.TenantAccountId && x.SubcontractorId == subcontractor.Id);

        if (includeInactive != true)
            query = query.Where(x => x.IsActive);

        var workers = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ThenBy(x => x.Email)
            .Select(x => new
            {
                WorkerId = x.Id,
                x.SubcontractorId,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive,
            })
            .ToListAsync(ct);

        return new OrdersUseCaseResult.Success(workers);
    }

    public async Task<OrdersUseCaseResult> ListOrderWorkers(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Podwykonawca)
            return PermissionDenied();

        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await IsSubcontractorInOrderScope(actor, orderId, ct))
            return TenantScopeViolation();

        var assignment = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == orderId && x.ContractorAccountId == actor.TenantAccountId, ct);
        if (assignment is null)
            return NotFound("ORDER_ASSIGNMENT_NOT_FOUND");

        var workers = await _db.Set<OrderV2WorkerEntity>()
            .AsNoTracking()
            .Where(x =>
                x.ContractorAccountId == actor.TenantAccountId
                && x.SubcontractorId == assignment.SubcontractorId
                && x.IsActive)
            .OrderBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .Select(x => new
            {
                WorkerId = x.Id,
                x.SubcontractorId,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive,
            })
            .ToListAsync(ct);

        return new OrdersUseCaseResult.Success(workers);
    }

    private async Task<bool> IsSubcontractorInOrderScope(OrdersActorContext actor, Guid orderId, CancellationToken ct)
    {
        var subcontractor = await ResolveCurrentSubcontractor(actor, ct);
        if (subcontractor is null)
            return false;

        return await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == actor.TenantAccountId
                     && x.SubcontractorId == subcontractor.Id,
                ct);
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

        var normalizedLogin = NormalizeEmail(account.Login);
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

    private static string NormalizeEmail(string email)
        => email.Trim().ToLowerInvariant();

    private static OrdersUseCaseResult PermissionDenied()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult TenantScopeViolation()
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound(string code)
    {
        return new OrdersUseCaseResult.NotFound(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));
    }
}
