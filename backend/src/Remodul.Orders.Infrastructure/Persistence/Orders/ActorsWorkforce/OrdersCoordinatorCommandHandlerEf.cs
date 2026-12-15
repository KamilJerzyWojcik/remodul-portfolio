using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersCoordinatorCommandHandlerEf(
    DbContext db,
    IOrdersAccountProvisioningPort accountProvisioningPort,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IPasswordGenerator passwordGenerator,
    IPasswordHasher passwordHasher)
{
    private readonly DbContext _db = db;
    private readonly IOrdersAccountProvisioningPort _accountProvisioningPort = accountProvisioningPort;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;

    public async Task<OrdersUseCaseResult> CreateCoordinator(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Wykonawca)
            return PermissionDenied(actor, "orders.coordinators", "create");

        var validationErrors = OrdersV2ValidationRules.ValidateManagedUserRequest(
            firstName,
            lastName,
            phone,
            email,
            password,
            passwordRequired: false);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var displayName = $"{firstName.Trim()} {lastName.Trim()}".Trim();
        var provisionResult = await _accountProvisioningPort.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Contractor,
                CompanyName: displayName,
                Login: normalizedEmail,
                Password: password),
            ct);

        if (provisionResult is ProvisionOrdersAccountResult.InvalidRequest)
            return Validation(Array.Empty<(string Field, string Message)>());

        if (provisionResult is ProvisionOrdersAccountResult.LoginAlreadyExists)
            return Conflict("VALIDATION_LOGIN_DUPLICATE");

        var account = ((ProvisionOrdersAccountResult.Success)provisionResult).Account;
        var profile = new OrderV2ActorProfileEntity
        {
            AccountId = account.AccountId,
            OrdersRole = "Koordynator",
            TenantAccountId = actor.TenantAccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = account.Login,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        };

        _db.Set<OrderV2ActorProfileEntity>().Add(profile);
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(
            Results.Created(
                $"/api/orders-v2/coordinators/{account.AccountId}",
                new
                {
                    AccountId = account.AccountId,
                    FirstName = profile.FirstName,
                    LastName = profile.LastName,
                    Phone = profile.Phone,
                    Email = account.Login,
                    OrdersRole = profile.OrdersRole,
                    IsActive = true,
                    GeneratedPassword = account.GeneratedPassword,
                }));
    }

    public async Task<OrdersUseCaseResult> UpdateCoordinator(Guid accountId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Wykonawca)
            return PermissionDenied(actor, "orders.coordinators", "update");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == accountId && x.OrdersRole == "Koordynator",
            ct);
        if (profile is null)
            return NotFound("MANAGED_USER_NOT_FOUND");

        if (profile.TenantAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders.coordinators", "update");

        var account = await _iamOrdersAccountManagementPort.GetById(accountId, ct);
        if (account is null || account.Role != "Contractor")
            return NotFound("MANAGED_USER_NOT_FOUND");

        var validationErrors = OrdersV2ValidationRules.ValidateManagedUserRequest(firstName, lastName, phone, email);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var duplicateExists = await _iamOrdersAccountManagementPort.ExistsByLogin(
            normalizedEmail,
            account.AccountId,
            ct);
        if (duplicateExists)
            return Conflict("VALIDATION_LOGIN_DUPLICATE");

        var displayName = $"{firstName.Trim()} {lastName.Trim()}".Trim();
        var updated = await _iamOrdersAccountManagementPort.UpdateAccount(
            account.AccountId,
            displayName,
            normalizedEmail,
            passwordHash: null,
            ct);
        if (!updated)
            return NotFound("MANAGED_USER_NOT_FOUND");

        profile.FirstName = firstName.Trim();
        profile.LastName = lastName.Trim();
        profile.Phone = phone.Trim();
        profile.Email = normalizedEmail;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            AccountId = account.AccountId,
            profile.FirstName,
            profile.LastName,
            profile.Phone,
            Email = normalizedEmail,
            OrdersRole = profile.OrdersRole,
            IsActive = profile.IsActive && account.IsActive,
        });
    }

    public async Task<OrdersUseCaseResult> ResetCoordinatorPassword(Guid accountId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Wykonawca)
            return PermissionDenied(actor, "orders.coordinators", "reset-password");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == accountId && x.OrdersRole == "Koordynator",
            ct);
        if (profile is null)
            return NotFound("MANAGED_USER_NOT_FOUND");

        if (profile.TenantAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders.coordinators", "reset-password");

        var account = await _iamOrdersAccountManagementPort.GetById(accountId, ct);
        if (account is null || account.Role != "Contractor")
            return NotFound("MANAGED_USER_NOT_FOUND");

        if (!profile.IsActive || !account.IsActive)
            return Conflict("MANAGED_USER_INACTIVE");

        var generatedPassword = _passwordGenerator.Generate();
        var updated = await _iamOrdersAccountManagementPort.SetPasswordHash(
            account.AccountId,
            _passwordHasher.HashPassword(generatedPassword),
            ct);
        if (!updated)
            return NotFound("MANAGED_USER_NOT_FOUND");

        return new OrdersUseCaseResult.Success(new { GeneratedPassword = generatedPassword });
    }

    public async Task<OrdersUseCaseResult> DeactivateCoordinator(Guid accountId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Wykonawca)
            return PermissionDenied(actor, "orders.coordinators", "deactivate");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == accountId && x.OrdersRole == "Koordynator",
            ct);
        if (profile is null)
            return NotFound("MANAGED_USER_NOT_FOUND");

        if (profile.TenantAccountId != actor.TenantAccountId)
            return TenantScopeViolation(actor, "orders.coordinators", "deactivate");

        var account = await _iamOrdersAccountManagementPort.GetById(accountId, ct);
        if (account is null || account.Role != "Contractor")
            return NotFound("MANAGED_USER_NOT_FOUND");

        profile.IsActive = false;
        await _iamOrdersAccountManagementPort.Deactivate(account.AccountId, ct);
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            AccountId = account.AccountId,
            FirstName = profile.FirstName ?? SplitDisplayName(account.CompanyName).FirstName,
            LastName = profile.LastName ?? SplitDisplayName(account.CompanyName).LastName,
            Phone = profile.Phone ?? string.Empty,
            Email = profile.Email ?? account.Login,
            OrdersRole = profile.OrdersRole,
            IsActive = false,
        });
    }

    private static (string FirstName, string LastName) SplitDisplayName(string companyName)
    {
        var parts = companyName.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length == 0)
            return (string.Empty, string.Empty);
        if (parts.Length == 1)
            return (parts[0], string.Empty);
        return (parts[0], string.Join(' ', parts.Skip(1)));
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
