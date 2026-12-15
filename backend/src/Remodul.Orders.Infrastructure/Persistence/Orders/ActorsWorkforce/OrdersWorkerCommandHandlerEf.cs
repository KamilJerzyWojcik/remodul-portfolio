using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersWorkerCommandHandlerEf(
    DbContext db,
    IPasswordGenerator passwordGenerator,
    IPasswordHasher passwordHasher,
    OrdersWorkerAccountSyncService accountSync)
{
    private readonly DbContext _db = db;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;
    private readonly OrdersWorkerAccountSyncService _accountSync = accountSync;

    public async Task<OrdersUseCaseResult> CreateWorker(
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.workers", "create");

        var validationErrors = OrdersV2ValidationRules.ValidateWorkerRequest(firstName, lastName, phone, email);
        if (validationErrors.Count > 0)
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_REQUIRED_FIELD",
                        fieldErrors = validationErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                    },
                    statusCode: StatusCodes.Status400BadRequest));

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var duplicateExists = await _db.Set<OrderV2WorkerEntity>().AsNoTracking().AnyAsync(
            x => x.ContractorAccountId == actor.TenantAccountId
                 && x.SubcontractorId == null
                 && x.Email == normalizedEmail,
            ct);
        if (duplicateExists)
            return new OrdersUseCaseResult.Conflict(
                Results.Json(
                    new { code = "VALIDATION_WORKER_EMAIL_DUPLICATE", fieldErrors = Array.Empty<object>() },
                    statusCode: StatusCodes.Status409Conflict));

        var generatedPassword = _passwordGenerator.Generate();
        var provisionResult = await _accountSync.ProvisionWorkerAccount(
            firstName,
            lastName,
            phone,
            normalizedEmail,
            generatedPassword,
            actor.TenantAccountId,
            ct);

        if (provisionResult is ProvisionOrdersAccountResult.InvalidRequest)
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new { code = "VALIDATION_REQUIRED_FIELD", fieldErrors = Array.Empty<object>() },
                    statusCode: StatusCodes.Status400BadRequest));

        if (provisionResult is ProvisionOrdersAccountResult.LoginAlreadyExists)
            return new OrdersUseCaseResult.Conflict(
                Results.Json(
                    new { code = "VALIDATION_LOGIN_DUPLICATE", fieldErrors = Array.Empty<object>() },
                    statusCode: StatusCodes.Status409Conflict));

        var account = ((ProvisionOrdersAccountResult.Success)provisionResult).Account;

        var worker = new OrderV2WorkerEntity
        {
            Id = Guid.NewGuid(),
            SubcontractorId = null,
            ContractorAccountId = actor.TenantAccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = normalizedEmail,
            PasswordHash = account.PasswordHash,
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
                    GeneratedPassword = generatedPassword,
                }));
    }

    public async Task<OrdersUseCaseResult> UpdateWorker(
        Guid workerId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.workers", "update");

        var worker = await _db.Set<OrderV2WorkerEntity>().SingleOrDefaultAsync(x => x.Id == workerId, ct);
        if (worker is null)
            return NotFound("WORKER_NOT_FOUND");

        if (worker.ContractorAccountId != actor.TenantAccountId || worker.SubcontractorId is not null)
            return TenantScopeViolation(actor, "orders.workers", "update");

        var validationErrors = OrdersV2ValidationRules.ValidateWorkerRequest(firstName, lastName, phone, email);
        if (validationErrors.Count > 0)
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_REQUIRED_FIELD",
                        fieldErrors = validationErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                    },
                    statusCode: StatusCodes.Status400BadRequest));

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var duplicateExists = await _db.Set<OrderV2WorkerEntity>().AsNoTracking().AnyAsync(
            x => x.ContractorAccountId == actor.TenantAccountId
                 && x.SubcontractorId == worker.SubcontractorId
                 && x.Email == normalizedEmail
                 && x.Id != worker.Id,
            ct);
        if (duplicateExists)
            return new OrdersUseCaseResult.Conflict(
                Results.Json(
                    new { code = "VALIDATION_WORKER_EMAIL_DUPLICATE", fieldErrors = Array.Empty<object>() },
                    statusCode: StatusCodes.Status409Conflict));

        var accountLink = await _accountSync.ResolveWorkerAccount(worker, actor.TenantAccountId, ct);
        if (accountLink is null)
            return NotFound("WORKER_NOT_FOUND");

        if (!string.Equals(accountLink.Account.Login, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            var loginDuplicateExists = await _accountSync.LoginExists(normalizedEmail, accountLink.Account.AccountId, ct);
            if (loginDuplicateExists)
                return new OrdersUseCaseResult.Conflict(
                    Results.Json(
                        new { code = "VALIDATION_LOGIN_DUPLICATE", fieldErrors = Array.Empty<object>() },
                        statusCode: StatusCodes.Status409Conflict));
        }

        var updated = await _accountSync.UpdateWorkerAccount(
            accountLink,
            firstName,
            lastName,
            phone,
            normalizedEmail,
            ct);
        if (!updated)
            return NotFound("WORKER_NOT_FOUND");

        worker.FirstName = firstName.Trim();
        worker.LastName = lastName.Trim();
        worker.Phone = phone.Trim();
        worker.Email = normalizedEmail;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            WorkerId = worker.Id,
            worker.SubcontractorId,
            worker.FirstName,
            worker.LastName,
            worker.Phone,
            worker.Email,
            worker.IsActive,
        });
    }

    public async Task<OrdersUseCaseResult> DeactivateWorker(Guid workerId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.workers", "deactivate");

        var worker = await _db.Set<OrderV2WorkerEntity>().SingleOrDefaultAsync(x => x.Id == workerId, ct);
        if (worker is null)
            return NotFound("WORKER_NOT_FOUND");

        if (worker.ContractorAccountId != actor.TenantAccountId || worker.SubcontractorId is not null)
            return TenantScopeViolation(actor, "orders.workers", "deactivate");

        var accountLink = await _accountSync.ResolveWorkerAccount(worker, actor.TenantAccountId, ct);
        if (accountLink is null)
            return NotFound("WORKER_NOT_FOUND");

        var deactivated = await _accountSync.DeactivateWorkerAccount(accountLink, ct);
        if (!deactivated)
            return NotFound("WORKER_NOT_FOUND");

        worker.IsActive = false;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            WorkerId = worker.Id,
            worker.SubcontractorId,
            worker.FirstName,
            worker.LastName,
            worker.Phone,
            worker.Email,
            worker.IsActive,
        });
    }

    public async Task<OrdersUseCaseResult> ResetWorkerPassword(Guid workerId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.workers", "reset-password");

        var worker = await _db.Set<OrderV2WorkerEntity>().SingleOrDefaultAsync(x => x.Id == workerId, ct);
        if (worker is null)
            return NotFound("WORKER_NOT_FOUND");

        if (worker.ContractorAccountId != actor.TenantAccountId || worker.SubcontractorId is not null)
            return TenantScopeViolation(actor, "orders.workers", "reset-password");

        if (!worker.IsActive)
            return Conflict("WORKER_INACTIVE");

        var accountLink = await _accountSync.ResolveWorkerAccount(worker, actor.TenantAccountId, ct);
        if (accountLink is null)
            return NotFound("WORKER_NOT_FOUND");

        if (!accountLink.Account.IsActive || !accountLink.Profile.IsActive)
            return Conflict("WORKER_INACTIVE");

        var generatedPassword = _passwordGenerator.Generate();
        var passwordHash = _passwordHasher.HashPassword(generatedPassword);
        worker.PasswordHash = passwordHash;
        var updated = await _accountSync.SetPasswordHash(accountLink, passwordHash, ct);
        if (!updated)
            return NotFound("WORKER_NOT_FOUND");

        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new { GeneratedPassword = generatedPassword });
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
}
