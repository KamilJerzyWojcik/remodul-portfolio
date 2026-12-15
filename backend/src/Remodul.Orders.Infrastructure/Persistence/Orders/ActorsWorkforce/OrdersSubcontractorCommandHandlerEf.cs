using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersSubcontractorCommandHandlerEf(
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

    public async Task<OrdersUseCaseResult> CreateSubcontractor(string firstName, string lastName, string phone, string email, string? password, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.subcontractors", "create");

        var validationErrors = OrdersV2ValidationRules.ValidateSubcontractorRequest(
            firstName,
            lastName,
            phone,
            email,
            password,
            passwordRequired: false);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var duplicateExists = await _db.Set<OrderV2SubcontractorEntity>().AsNoTracking().AnyAsync(
            x => x.ContractorAccountId == actor.TenantAccountId && x.Email == normalizedEmail,
            ct);
        if (duplicateExists)
            return Conflict("VALIDATION_SUBCONTRACTOR_EMAIL_DUPLICATE");

        var provisionResult = await _accountProvisioningPort.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Contractor,
                CompanyName: $"{firstName.Trim()} {lastName.Trim()}".Trim(),
                Login: normalizedEmail,
                Password: password),
            ct);

        if (provisionResult is ProvisionOrdersAccountResult.InvalidRequest)
            return Validation(Array.Empty<(string Field, string Message)>());
        if (provisionResult is ProvisionOrdersAccountResult.LoginAlreadyExists)
            return Conflict("VALIDATION_LOGIN_DUPLICATE");

        var provisionedAccount = ((ProvisionOrdersAccountResult.Success)provisionResult).Account;
        var generatedPassword = provisionedAccount.GeneratedPassword;
        var generatedPasswordHash = provisionedAccount.PasswordHash;
        var now = DateTimeOffset.UtcNow;

        var profile = new OrderV2ActorProfileEntity
        {
            AccountId = provisionedAccount.AccountId,
            OrdersRole = "Podwykonawca",
            TenantAccountId = actor.TenantAccountId,
            IsActive = true,
            CreatedAt = now,
        };

        var subcontractor = new OrderV2SubcontractorEntity
        {
            Id = Guid.NewGuid(),
            ContractorAccountId = actor.TenantAccountId,
            AccountId = provisionedAccount.AccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = normalizedEmail,
            PasswordHash = generatedPasswordHash,
            IsActive = true,
            CreatedAt = now,
        };

        _db.Set<OrderV2ActorProfileEntity>().Add(profile);
        _db.Set<OrderV2SubcontractorEntity>().Add(subcontractor);
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(
            Results.Created(
                $"/api/orders-v2/subcontractors/{subcontractor.Id}",
                new
                {
                    SubcontractorId = subcontractor.Id,
                    subcontractor.FirstName,
                    subcontractor.LastName,
                    subcontractor.Phone,
                    subcontractor.Email,
                    subcontractor.IsActive,
                    GeneratedPassword = generatedPassword,
                }));
    }

    public async Task<OrdersUseCaseResult> UpdateSubcontractor(Guid subcontractorId, string firstName, string lastName, string phone, string email, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.subcontractors", "update");

        var managed = await ResolveSubcontractorWithIam(subcontractorId, actor, ct, "update");
        if (managed.Denied is not null)
            return managed.Denied;
        if (managed.Subcontractor is null || managed.Account is null)
            return NotFound("SUBCONTRACTOR_NOT_FOUND");

        var validationErrors = OrdersV2ValidationRules.ValidateSubcontractorRequest(firstName, lastName, phone, email);
        if (validationErrors.Count > 0)
            return Validation(validationErrors);

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var duplicateExists = await _db.Set<OrderV2SubcontractorEntity>().AsNoTracking().AnyAsync(
            x => x.ContractorAccountId == actor.TenantAccountId
                 && x.Email == normalizedEmail
                 && x.Id != managed.Subcontractor.Id,
            ct);
        if (duplicateExists)
            return Conflict("VALIDATION_SUBCONTRACTOR_EMAIL_DUPLICATE");

        var loginDuplicateExists = await _iamOrdersAccountManagementPort.ExistsByLogin(
            normalizedEmail,
            managed.Account.AccountId,
            ct);
        if (loginDuplicateExists)
            return Conflict("VALIDATION_LOGIN_DUPLICATE");

        managed.Subcontractor.FirstName = firstName.Trim();
        managed.Subcontractor.LastName = lastName.Trim();
        managed.Subcontractor.Phone = phone.Trim();
        managed.Subcontractor.Email = normalizedEmail;

        var accountUpdated = await _iamOrdersAccountManagementPort.UpdateAccount(
            managed.Account.AccountId,
            $"{managed.Subcontractor.FirstName} {managed.Subcontractor.LastName}".Trim(),
            normalizedEmail,
            passwordHash: null,
            ct);
        if (!accountUpdated)
            return NotFound("SUBCONTRACTOR_NOT_FOUND");

        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            SubcontractorId = managed.Subcontractor.Id,
            managed.Subcontractor.FirstName,
            managed.Subcontractor.LastName,
            managed.Subcontractor.Phone,
            managed.Subcontractor.Email,
            managed.Subcontractor.IsActive,
        });
    }

    public async Task<OrdersUseCaseResult> ResetSubcontractorPassword(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.subcontractors", "reset-password");

        var managed = await ResolveSubcontractorWithIam(subcontractorId, actor, ct, "reset-password");
        if (managed.Denied is not null)
            return managed.Denied;
        if (managed.Subcontractor is null || managed.Account is null || managed.Profile is null)
            return NotFound("SUBCONTRACTOR_NOT_FOUND");
        if (!managed.Subcontractor.IsActive || !managed.Profile.IsActive || !managed.Account.IsActive)
            return Conflict("SUBCONTRACTOR_INACTIVE");

        var generatedPassword = _passwordGenerator.Generate();
        var generatedPasswordHash = _passwordHasher.HashPassword(generatedPassword);
        var passwordUpdated = await _iamOrdersAccountManagementPort.SetPasswordHash(managed.Account.AccountId, generatedPasswordHash, ct);
        if (!passwordUpdated)
            return NotFound("SUBCONTRACTOR_NOT_FOUND");

        managed.Subcontractor.PasswordHash = generatedPasswordHash;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new { GeneratedPassword = generatedPassword });
    }

    public async Task<OrdersUseCaseResult> DeactivateSubcontractor(Guid subcontractorId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied(actor, "orders.subcontractors", "deactivate");

        var managed = await ResolveSubcontractorWithIam(subcontractorId, actor, ct, "deactivate");
        if (managed.Denied is not null)
            return managed.Denied;
        if (managed.Subcontractor is null || managed.Account is null || managed.Profile is null)
            return NotFound("SUBCONTRACTOR_NOT_FOUND");

        managed.Subcontractor.IsActive = false;
        await _iamOrdersAccountManagementPort.Deactivate(managed.Account.AccountId, ct);
        managed.Profile.IsActive = false;
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            SubcontractorId = managed.Subcontractor.Id,
            managed.Subcontractor.FirstName,
            managed.Subcontractor.LastName,
            managed.Subcontractor.Phone,
            managed.Subcontractor.Email,
            managed.Subcontractor.IsActive,
        });
    }

    private async Task<(OrderV2SubcontractorEntity? Subcontractor, IamOrdersAccountModel? Account, OrderV2ActorProfileEntity? Profile, OrdersUseCaseResult? Denied)> ResolveSubcontractorWithIam(
        Guid subcontractorId,
        OrdersActorContext actor,
        CancellationToken ct,
        string action)
    {
        var subcontractor = await _db.Set<OrderV2SubcontractorEntity>().SingleOrDefaultAsync(x => x.Id == subcontractorId, ct);
        if (subcontractor is null)
            return (null, null, null, null);

        if (subcontractor.ContractorAccountId != actor.TenantAccountId)
            return (null, null, null, TenantScopeViolation(actor, "orders.subcontractors", action));

        if (subcontractor.AccountId is null)
            return (subcontractor, null, null, Conflict("SUBCONTRACTOR_ACCOUNT_NOT_LINKED"));

        var account = await _iamOrdersAccountManagementPort.GetById(subcontractor.AccountId.Value, ct);
        if (account is null || account.Role != "Contractor")
            return (subcontractor, null, null, Conflict("SUBCONTRACTOR_ACCOUNT_NOT_LINKED"));

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == account.AccountId && x.OrdersRole == "Podwykonawca",
            ct);
        if (profile is null)
            return (subcontractor, account, null, Conflict("SUBCONTRACTOR_ACCOUNT_NOT_LINKED"));

        if (profile.TenantAccountId != actor.TenantAccountId)
            return (subcontractor, account, profile, TenantScopeViolation(actor, "orders.subcontractors", action));

        return (subcontractor, account, profile, null);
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
