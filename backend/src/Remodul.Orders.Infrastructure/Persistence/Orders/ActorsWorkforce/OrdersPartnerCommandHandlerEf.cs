using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersPartnerCommandHandlerEf(
    DbContext db,
    IPasswordHasher passwordHasher,
    IPasswordGenerator passwordGenerator,
    IOrdersAccountProvisioningPort accountProvisioningPort,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
{
    private readonly DbContext _db = db;
    private readonly IPasswordHasher _passwordHasher = passwordHasher;
    private readonly IPasswordGenerator _passwordGenerator = passwordGenerator;
    private readonly IOrdersAccountProvisioningPort _accountProvisioningPort = accountProvisioningPort;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<OrdersUseCaseResult> CreatePartner(
        string firstName,
        string lastName,
        string phone,
        string email,
        string? password,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.partners", "create");

        var validationErrors = OrdersV2ValidationRules.ValidatePartnerRequest(
            firstName,
            lastName,
            phone,
            email,
            password,
            passwordRequired: false);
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
        var provisionResult = await _accountProvisioningPort.Provision(
            new ProvisionOrdersAccountCommand(
                Role: OrdersProvisioningAccountRole.Client,
                CompanyName: $"{firstName.Trim()} {lastName.Trim()}",
                Login: normalizedEmail,
                Password: password),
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
        var profile = new OrderV2ActorProfileEntity
        {
            AccountId = account.AccountId,
            OrdersRole = "Partner",
            TenantAccountId = actor.TenantAccountId,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
        };
        var partnerContact = new OrderV2PartnerContactEntity
        {
            AccountId = account.AccountId,
            TenantAccountId = actor.TenantAccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = account.Login,
            IsActive = profile.IsActive,
            CreatedAt = DateTimeOffset.UtcNow,
        };

        _db.Set<OrderV2ActorProfileEntity>().Add(profile);
        _db.Set<OrderV2PartnerContactEntity>().Add(partnerContact);
        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(
            Results.Created(
                $"/api/orders-v2/partners/{account.AccountId}",
                new
                {
                    PartnerId = account.AccountId,
                    FirstName = firstName.Trim(),
                    LastName = lastName.Trim(),
                    Phone = phone.Trim(),
                    Email = account.Login,
                    IsActive = profile.IsActive,
                    GeneratedPassword = account.GeneratedPassword,
                }));
    }

    public async Task<OrdersUseCaseResult> UpdatePartner(
        Guid partnerId,
        string firstName,
        string lastName,
        string phone,
        string email,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.partners", "update");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == partnerId
                 && x.OrdersRole == "Partner"
                 && x.TenantAccountId == actor.TenantAccountId,
            ct);
        if (profile is null)
            return NotFound("PARTNER_NOT_FOUND");

        var account = await _iamOrdersAccountManagementPort.GetById(partnerId, ct);
        if (account is null)
            return NotFound("PARTNER_NOT_FOUND");

        var validationErrors = OrdersV2ValidationRules.ValidatePartnerRequest(
            firstName,
            lastName,
            phone,
            email,
            password: null,
            passwordRequired: false);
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
        if (!string.Equals(account.Login, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            var loginDuplicateExists = await _iamOrdersAccountManagementPort.ExistsByLogin(
                normalizedEmail,
                account.AccountId,
                ct);
            if (loginDuplicateExists)
                return new OrdersUseCaseResult.Conflict(
                    Results.Json(
                        new
                        {
                            code = "VALIDATION_LOGIN_DUPLICATE",
                            fieldErrors = Array.Empty<object>(),
                        },
                        statusCode: StatusCodes.Status409Conflict));
        }

        var updated = await _iamOrdersAccountManagementPort.UpdateAccount(
            account.AccountId,
            $"{firstName.Trim()} {lastName.Trim()}",
            normalizedEmail,
            passwordHash: null,
            ct);
        if (!updated)
            return NotFound("PARTNER_NOT_FOUND");

        var partnerContact = await _db.Set<OrderV2PartnerContactEntity>().SingleOrDefaultAsync(x => x.AccountId == account.AccountId, ct);
        if (partnerContact is null)
        {
            partnerContact = new OrderV2PartnerContactEntity
            {
                AccountId = account.AccountId,
                CreatedAt = DateTimeOffset.UtcNow,
            };
            _db.Set<OrderV2PartnerContactEntity>().Add(partnerContact);
        }

        partnerContact.TenantAccountId = actor.TenantAccountId;
        partnerContact.FirstName = firstName.Trim();
        partnerContact.LastName = lastName.Trim();
        partnerContact.Phone = phone.Trim();
        partnerContact.Email = normalizedEmail;
        partnerContact.IsActive = profile.IsActive;
        partnerContact.UpdatedAt = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(ct);

        return new OrdersUseCaseResult.Success(new
        {
            PartnerId = account.AccountId,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            Phone = phone.Trim(),
            Email = normalizedEmail,
            IsActive = profile.IsActive && account.IsActive,
        });
    }

    public async Task<OrdersUseCaseResult> ResetPartnerPassword(Guid partnerId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.partners", "reset-password");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == partnerId
                 && x.OrdersRole == "Partner"
                 && x.TenantAccountId == actor.TenantAccountId,
            ct);
        if (profile is null)
            return NotFound("PARTNER_NOT_FOUND");

        var account = await _iamOrdersAccountManagementPort.GetById(partnerId, ct);
        if (account is null)
            return NotFound("PARTNER_NOT_FOUND");

        if (!profile.IsActive || !account.IsActive)
            return Conflict("PARTNER_INACTIVE");

        var generatedPassword = _passwordGenerator.Generate();
        var updated = await _iamOrdersAccountManagementPort.SetPasswordHash(
            account.AccountId,
            _passwordHasher.HashPassword(generatedPassword),
            ct);
        if (!updated)
            return NotFound("PARTNER_NOT_FOUND");

        return new OrdersUseCaseResult.Success(new { GeneratedPassword = generatedPassword });
    }

    public async Task<OrdersUseCaseResult> DeactivatePartner(Guid partnerId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied(actor, "orders.partners", "deactivate");

        var profile = await _db.Set<OrderV2ActorProfileEntity>().SingleOrDefaultAsync(
            x => x.AccountId == partnerId
                 && x.OrdersRole == "Partner"
                 && x.TenantAccountId == actor.TenantAccountId,
            ct);
        if (profile is null)
            return NotFound("PARTNER_NOT_FOUND");

        var account = await _iamOrdersAccountManagementPort.GetById(partnerId, ct);
        if (account is null)
            return NotFound("PARTNER_NOT_FOUND");

        await _iamOrdersAccountManagementPort.Deactivate(account.AccountId, ct);
        profile.IsActive = false;
        var partnerContact = await _db.Set<OrderV2PartnerContactEntity>().SingleOrDefaultAsync(x => x.AccountId == account.AccountId, ct);
        if (partnerContact is not null)
        {
            partnerContact.IsActive = false;
            partnerContact.UpdatedAt = DateTimeOffset.UtcNow;
        }
        await _db.SaveChangesAsync(ct);

        var (firstName, lastName) = SplitDisplayName(account.CompanyName);

        return new OrdersUseCaseResult.Success(new
        {
            PartnerId = account.AccountId,
            FirstName = firstName,
            LastName = lastName,
            Phone = partnerContact?.Phone ?? string.Empty,
            Email = partnerContact?.Email ?? account.Login,
            IsActive = false,
        });
    }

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

    private static (string FirstName, string LastName) SplitDisplayName(string companyName)
    {
        var normalized = companyName.Trim();
        if (string.IsNullOrWhiteSpace(normalized))
            return (string.Empty, string.Empty);

        var parts = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length == 1)
            return (parts[0], string.Empty);

        var firstName = parts[0];
        var lastName = string.Join(' ', parts.Skip(1));
        return (firstName, lastName);
    }
}
