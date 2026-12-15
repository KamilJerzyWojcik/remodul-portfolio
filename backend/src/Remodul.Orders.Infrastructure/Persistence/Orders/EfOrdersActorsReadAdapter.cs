using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersActorsReadAdapter(
    DbContext db,
    IExecutorCompanyReadRepository executorCompanies,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort)
    : IOrdersActorsQueryPort
{
    private readonly DbContext _db = db;
    private readonly IExecutorCompanyReadRepository _executorCompanies = executorCompanies;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;

    public async Task<OrdersUseCaseResult> ListExecutorCompanies(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
        {
            return new OrdersUseCaseResult.Forbidden(
                Results.Json(
                    new
                    {
                        code = "PERMISSION_DENIED",
                        fieldErrors = Array.Empty<object>(),
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        var companies = await _executorCompanies.ListActiveForClientTenant(actor.TenantAccountId, ct);
        var response = companies
            .Select(x => new
            {
                x.AccountId,
                x.CompanyName,
            })
            .ToList();

        return new OrdersUseCaseResult.Success(response);
    }

    public async Task<OrdersUseCaseResult> ListPartners(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied();

        var profiles = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .Where(x => x.OrdersRole == "Partner" && x.TenantAccountId == actor.TenantAccountId)
            .ToListAsync(ct);
        var contactsById = await _db.Set<OrderV2PartnerContactEntity>()
            .AsNoTracking()
            .Where(x => x.TenantAccountId == actor.TenantAccountId)
            .ToDictionaryAsync(x => x.AccountId, ct);

        var accountsById = await _iamOrdersAccountManagementPort.GetByIds(
            profiles.Select(x => x.AccountId).Distinct().ToArray(),
            ct);

        var partnerRows = profiles
            .Select(profile =>
            {
                accountsById.TryGetValue(profile.AccountId, out var account);
                contactsById.TryGetValue(profile.AccountId, out var contact);
                return new
                {
                    PartnerId = profile.AccountId,
                    CreatedAt = contact?.CreatedAt ?? profile.CreatedAt,
                    CompanyName = account?.CompanyName ?? string.Empty,
                    Login = account?.Login ?? string.Empty,
                    Contact = contact,
                    IsActive = profile.IsActive && account is { IsActive: true } && (contact?.IsActive ?? true),
                };
            })
            .Where(x => includeInactive == true || x.IsActive)
            .Select(x =>
            {
                var (firstName, lastName) = SplitDisplayName(x.CompanyName);
                return new
                {
                    x.PartnerId,
                    x.CreatedAt,
                    FirstName = x.Contact?.FirstName ?? firstName,
                    LastName = x.Contact?.LastName ?? lastName,
                    Phone = x.Contact?.Phone ?? string.Empty,
                    Email = x.Contact?.Email ?? x.Login,
                    x.IsActive,
                };
            })
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ThenBy(x => x.Email)
            .Select(x => new
            {
                x.PartnerId,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive,
            })
            .ToList();

        return new OrdersUseCaseResult.Success(partnerRows);
    }

    public async Task<OrdersUseCaseResult> ListWarehousemen(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
            return PermissionDenied();

        var profiles = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .Where(x => x.OrdersRole == "Magazynier" && x.TenantAccountId == actor.TenantAccountId)
            .ToListAsync(ct);
        var contactsById = await _db.Set<OrderV2WarehousemanContactEntity>()
            .AsNoTracking()
            .Where(x => x.TenantAccountId == actor.TenantAccountId)
            .ToDictionaryAsync(x => x.AccountId, ct);

        var accountsById = await _iamOrdersAccountManagementPort.GetByIds(
            profiles.Select(x => x.AccountId).Distinct().ToArray(),
            ct);

        var warehousemanRows = profiles
            .Select(profile =>
            {
                accountsById.TryGetValue(profile.AccountId, out var account);
                contactsById.TryGetValue(profile.AccountId, out var contact);
                return new
                {
                    WarehousemanId = profile.AccountId,
                    CreatedAt = contact?.CreatedAt ?? profile.CreatedAt,
                    CompanyName = account?.CompanyName ?? string.Empty,
                    Login = account?.Login ?? string.Empty,
                    Contact = contact,
                    IsActive = profile.IsActive && account is { IsActive: true } && (contact?.IsActive ?? true),
                };
            })
            .Where(x => includeInactive == true || x.IsActive)
            .Select(x =>
            {
                var (firstName, lastName) = SplitDisplayName(x.CompanyName);
                return new
                {
                    x.WarehousemanId,
                    x.CreatedAt,
                    FirstName = x.Contact?.FirstName ?? firstName,
                    LastName = x.Contact?.LastName ?? lastName,
                    Phone = x.Contact?.Phone ?? string.Empty,
                    Email = x.Contact?.Email ?? x.Login,
                    x.IsActive,
                };
            })
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ThenBy(x => x.Email)
            .Select(x => new
            {
                x.WarehousemanId,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive,
            })
            .ToList();

        return new OrdersUseCaseResult.Success(warehousemanRows);
    }

    public Task<OrdersUseCaseResult> ListSpecialists(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        => ListManagedUsers(actor, includeInactive, ct, OrdersRole.Klient, "Specjalista", "Client");

    public Task<OrdersUseCaseResult> ListCoordinators(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
        => ListManagedUsers(actor, includeInactive, ct, OrdersRole.Wykonawca, "Koordynator", "Contractor");

    public async Task<OrdersUseCaseResult> ListSubcontractors(OrdersActorContext actor, bool? includeInactive, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied();

        var query = _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == actor.TenantAccountId);

        if (includeInactive != true)
            query = query.Where(x => x.IsActive);

        var subcontractors = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ThenBy(x => x.Email)
            .Select(x => new
            {
                SubcontractorId = x.Id,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.IsActive,
            })
            .ToListAsync(ct);

        return new OrdersUseCaseResult.Success(subcontractors);
    }

    private async Task<OrdersUseCaseResult> ListManagedUsers(
        OrdersActorContext actor,
        bool? includeInactive,
        CancellationToken ct,
        OrdersRole ownerRole,
        string managedOrdersRole,
        string managedAccountRole)
    {
        if (actor.Role != ownerRole)
            return PermissionDenied();

        var profiles = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .Where(x =>
                x.TenantAccountId == actor.TenantAccountId
                && x.OrdersRole == managedOrdersRole)
            .ToListAsync(ct);

        var accountsById = await _iamOrdersAccountManagementPort.GetByIds(
            profiles.Select(x => x.AccountId).Distinct().ToArray(),
            ct);

        var rows = profiles
            .Select(profile =>
            {
                accountsById.TryGetValue(profile.AccountId, out var account);
                var (firstName, lastName) = SplitDisplayName(account?.CompanyName ?? string.Empty);
                return new
                {
                    profile.AccountId,
                    FirstName = profile.FirstName ?? firstName,
                    LastName = profile.LastName ?? lastName,
                    Phone = profile.Phone ?? string.Empty,
                    Email = profile.Email ?? account?.Login ?? string.Empty,
                    profile.OrdersRole,
                    Role = account?.Role,
                    profile.CreatedAt,
                    IsActive = profile.IsActive && account is { IsActive: true },
                };
            })
            .Where(x => x.Role == managedAccountRole)
            .Where(x => includeInactive == true || x.IsActive)
            .OrderByDescending(x => x.CreatedAt)
            .ThenBy(x => x.LastName)
            .ThenBy(x => x.FirstName)
            .ThenBy(x => x.Email)
            .Select(x => new
            {
                x.AccountId,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.Email,
                x.OrdersRole,
                x.IsActive,
            })
            .ToList();

        return new OrdersUseCaseResult.Success(rows);
    }

    private static OrdersUseCaseResult PermissionDenied()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static (string FirstName, string LastName) SplitDisplayName(string companyName)
    {
        var normalized = companyName.Trim();
        if (string.IsNullOrWhiteSpace(normalized))
            return (string.Empty, string.Empty);

        var parts = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length == 1)
            return (parts[0], string.Empty);

        return (parts[0], string.Join(' ', parts.Skip(1)));
    }
}
