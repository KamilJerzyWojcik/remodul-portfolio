using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersWarehousemanCommandHandlerEf(
    DbContext db,
    IPasswordGenerator passwordGenerator,
    IPasswordHasher passwordHasher,
    IOrdersAccountProvisioningPort accountProvisioningPort,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private readonly DbContext _db = db;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;
    private readonly IOrdersAccountProvisioningPort _accountProvisioningPort = accountProvisioningPort;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<OrdersUseCaseResult> CreateWarehouseman(
        string firstName,
        string lastName,
        string phone,
        string email,
        string? password,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.warehousemen", "create");

        var validationErrors = OrdersV2ValidationRules.ValidatePartnerRequest(
            firstName,
            lastName,
            phone,
            email,
            password,
            passwordRequired: false);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var provisionResult = await _accountProvisioningPort.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Client,
                CompanyName: $"{firstName.Trim()} {lastName.Trim()}",
                Login: normalizedEmail,
                Password: password),
            ct);

        if (provisionResult is ProvisionOrdersAccountResult.InvalidRequest)
            return Validation([]);

        if (provisionResult is ProvisionOrdersAccountResult.LoginAlreadyExists)
            return Conflict("VALIDATION_LOGIN_DUPLICATE");

        var account = ((ProvisionOrdersAccountResult.Success)provisionResult).Account;
        var profile = new OrderV2ActorProfileEntity
        {
            AccountId = account.AccountId,
            OrdersRole = "Magazynier",
            TenantAccountId = actor.TenantAccountId,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        };
        var contact = new OrderV2WarehousemanContactEntity
        {
            AccountId = account.AccountId,
            TenantAccountId = actor.TenantAccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = account.Login,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        };

        _db.Set<OrderV2ActorProfileEntity>().Add(profile);
        _db.Set<OrderV2WarehousemanContactEntity>().Add(contact);
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(
            Results.Created(
                $"/api/orders-v2/warehousemen/{account.AccountId}",
                new
                {
                    WarehousemanId = account.AccountId,
                    FirstName = contact.FirstName,
                    LastName = contact.LastName,
                    Phone = contact.Phone,
                    Email = contact.Email,
                    IsActive = true,
                    GeneratedPassword = account.GeneratedPassword,
                }));
    }

    public async Task<OrdersUseCaseResult> UpdateWarehouseman(
        Guid warehousemanId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.warehousemen", "update");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == warehousemanId
                 && x.OrdersRole == "Magazynier"
                 && x.TenantAccountId == actor.TenantAccountId,
            ct);
        if (profile is null)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        var account = await _iamOrdersAccountManagementPort.GetById(warehousemanId, ct);
        if (account is null)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        var validationErrors = OrdersV2ValidationRules.ValidatePartnerRequest(
            firstName,
            lastName,
            phone,
            email,
            password: null,
            passwordRequired: false);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        if (!string.Equals(account.Login, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            var loginDuplicateExists = await _iamOrdersAccountManagementPort.ExistsByLogin(
                normalizedEmail,
                account.AccountId,
                ct);
            if (loginDuplicateExists)
                return Conflict("VALIDATION_LOGIN_DUPLICATE");
        }

        var updated = await _iamOrdersAccountManagementPort.UpdateAccount(
            account.AccountId,
            $"{firstName.Trim()} {lastName.Trim()}",
            normalizedEmail,
            passwordHash: null,
            ct);
        if (!updated)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        var contact = await _db.Set<OrderV2WarehousemanContactEntity>().SingleOrDefaultAsync(x => x.AccountId == warehousemanId, ct);
        if (contact is null)
        {
            contact = new OrderV2WarehousemanContactEntity
            {
                AccountId = warehousemanId,
                CreatedAt = DateTimeOffset.UtcNow,
            };
            _db.Set<OrderV2WarehousemanContactEntity>().Add(contact);
        }

        contact.TenantAccountId = actor.TenantAccountId;
        contact.FirstName = firstName.Trim();
        contact.LastName = lastName.Trim();
        contact.Phone = phone.Trim();
        contact.Email = normalizedEmail;
        contact.IsActive = profile.IsActive;
        contact.UpdatedAt = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            WarehousemanId = account.AccountId,
            FirstName = contact.FirstName,
            LastName = contact.LastName,
            Phone = contact.Phone,
            Email = contact.Email,
            IsActive = profile.IsActive && account.IsActive,
        });
    }

    public async Task<OrdersUseCaseResult> DeactivateWarehouseman(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.warehousemen", "deactivate");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == warehousemanId
                 && x.OrdersRole == "Magazynier"
                 && x.TenantAccountId == actor.TenantAccountId,
            ct);
        if (profile is null)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        var account = await _iamOrdersAccountManagementPort.GetById(warehousemanId, ct);
        if (account is null)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        await _iamOrdersAccountManagementPort.Deactivate(account.AccountId, ct);
        profile.IsActive = false;

        var contact = await _db.Set<OrderV2WarehousemanContactEntity>().SingleOrDefaultAsync(x => x.AccountId == warehousemanId, ct);
        if (contact is not null)
        {
            contact.IsActive = false;
            contact.UpdatedAt = DateTimeOffset.UtcNow;
        }

        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            WarehousemanId = account.AccountId,
            FirstName = contact?.FirstName ?? string.Empty,
            LastName = contact?.LastName ?? string.Empty,
            Phone = contact?.Phone ?? string.Empty,
            Email = contact?.Email ?? account.Login,
            IsActive = false,
        });
    }

    public async Task<OrdersUseCaseResult> ResetWarehousemanPassword(Guid warehousemanId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.warehousemen", "reset-password");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == warehousemanId
                 && x.OrdersRole == "Magazynier"
                 && x.TenantAccountId == actor.TenantAccountId,
            ct);
        if (profile is null)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        var account = await _iamOrdersAccountManagementPort.GetById(warehousemanId, ct);
        if (account is null)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        if (!profile.IsActive || !account.IsActive)
            return Conflict("WAREHOUSEMAN_INACTIVE");

        var generatedPassword = _passwordGenerator.Generate();
        var updated = await _iamOrdersAccountManagementPort.SetPasswordHash(
            account.AccountId,
            _passwordHasher.HashPassword(generatedPassword),
            ct);
        if (!updated)
            return NotFound("WAREHOUSEMAN_NOT_FOUND");

        return new OrdersUseCaseResult.Success(new { GeneratedPassword = generatedPassword });
    }

    private static OrdersUseCaseResult Validation(IEnumerable<(string Field, string Message)> validationErrors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = validationErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status409Conflict));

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
