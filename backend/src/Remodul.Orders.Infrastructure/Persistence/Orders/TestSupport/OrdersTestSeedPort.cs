using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.TestSupport;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence.TestSupport;

public sealed class OrdersTestSeedPort(
    DbContext dbContext,
    IPasswordHasher passwordHasher,
    OrdersForemanWorkDocumentationTestScenarioSeeder foremanWorkDocumentationSeeder) : IOrdersTestSeedPort
{
    private static readonly HashSet<string> AllowedBusinessStatuses = new(StringComparer.Ordinal)
    {
        "Draft",
        "DoUzupelnienia",
        "Gotowe72h",
        "Kara72h",
        "WRealizacji",
        "WystawianieFaktury",
        "FakturaWystawiona",
        "Zamkniete",
        "Odwolane",
    };

    private static readonly HashSet<string> AllowedFormStages = new(StringComparer.Ordinal)
    {
        "Inicjalizacja",
        "ZbieranieInformacji",
        "WRealizacji",
        "WystawianieFaktury",
    };

    public async Task<OrdersTestSeedFailure?> Seed(
        OrdersTestSeedRequest request,
        CancellationToken cancellationToken)
    {
        foreach (var profile in request.Profiles)
        {
            if (!OrdersRoleMapper.TryParse(profile.OrdersRole.Trim(), out _))
                return Failure("INVALID_ORDERS_V2_ROLE");

            await ReplaceActorProfile(
                profile.AccountId,
                profile.OrdersRole.Trim(),
                profile.TenantAccountId,
                profile.IsActive,
                profile.FirstName,
                profile.LastName,
                null,
                profile.Email,
                cancellationToken);
        }

        foreach (var partner in request.Partners)
        {
            if (!IsClientRole(partner.ClientRole))
                return Failure("INVALID_ORDERS_V2_CLIENT_ROLE");

            if (string.IsNullOrWhiteSpace(partner.Email))
                return Failure("MISSING_ORDERS_V2_PARTNER_EMAIL");

            var normalizedEmail = NormalizeEmail(partner.Email);
            await ReplaceActorProfile(
                partner.AccountId,
                OrdersRoleMapper.ToWire(OrdersRole.Partner),
                partner.ClientAccountId,
                partner.IsActive,
                partner.FirstName,
                partner.LastName,
                partner.Phone,
                partner.Email,
                cancellationToken);

            await dbContext.Set<OrderV2PartnerContactEntity>()
                .Where(x => x.AccountId == partner.AccountId)
                .ExecuteDeleteAsync(cancellationToken);
            DetachTrackedEntries<OrderV2PartnerContactEntity>(x => x.AccountId == partner.AccountId);

            dbContext.Set<OrderV2PartnerContactEntity>().Add(new OrderV2PartnerContactEntity
            {
                AccountId = partner.AccountId,
                TenantAccountId = partner.ClientAccountId,
                FirstName = partner.FirstName.Trim(),
                LastName = partner.LastName.Trim(),
                Phone = partner.Phone.Trim(),
                Email = normalizedEmail,
                IsActive = partner.IsActive,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = null,
            });
        }

        foreach (var warehouseman in request.Warehousemen)
        {
            if (!IsClientRole(warehouseman.ClientRole))
                return Failure("INVALID_ORDERS_V2_CLIENT_ROLE");

            if (string.IsNullOrWhiteSpace(warehouseman.Email))
                return Failure("MISSING_ORDERS_V2_WAREHOUSEMAN_EMAIL");

            var normalizedEmail = NormalizeEmail(warehouseman.Email);
            await ReplaceActorProfile(
                warehouseman.AccountId,
                OrdersRoleMapper.ToWire(OrdersRole.Magazynier),
                warehouseman.ClientAccountId,
                warehouseman.IsActive,
                warehouseman.FirstName,
                warehouseman.LastName,
                warehouseman.Phone,
                warehouseman.Email,
                cancellationToken);

            await dbContext.Set<OrderV2WarehousemanContactEntity>()
                .Where(x => x.AccountId == warehouseman.AccountId)
                .ExecuteDeleteAsync(cancellationToken);
            DetachTrackedEntries<OrderV2WarehousemanContactEntity>(x => x.AccountId == warehouseman.AccountId);

            dbContext.Set<OrderV2WarehousemanContactEntity>().Add(new OrderV2WarehousemanContactEntity
            {
                AccountId = warehouseman.AccountId,
                TenantAccountId = warehouseman.ClientAccountId,
                FirstName = warehouseman.FirstName.Trim(),
                LastName = warehouseman.LastName.Trim(),
                Phone = warehouseman.Phone.Trim(),
                Email = normalizedEmail,
                IsActive = warehouseman.IsActive,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = null,
            });
        }

        foreach (var subcontractor in request.Subcontractors)
        {
            if (!IsContractorRole(subcontractor.ContractorRole))
                return Failure("INVALID_ORDERS_V2_CONTRACTOR_ROLE");

            if (string.IsNullOrWhiteSpace(subcontractor.Email))
                return Failure("MISSING_ORDERS_V2_SUBCONTRACTOR_EMAIL");

            if (!TrySeedId(subcontractor.Id, out var subcontractorId))
                return Failure("INVALID_ORDERS_V2_SUBCONTRACTOR_ID");

            await dbContext.Set<OrderV2WorkerEntity>()
                .Where(x => x.SubcontractorId == subcontractorId)
                .ExecuteDeleteAsync(cancellationToken);
            await dbContext.Set<OrderV2SubcontractorEntity>()
                .Where(x => x.Id == subcontractorId)
                .ExecuteDeleteAsync(cancellationToken);
            DetachTrackedEntries<OrderV2WorkerEntity>(x => x.SubcontractorId == subcontractorId);
            DetachTrackedEntries<OrderV2SubcontractorEntity>(x => x.Id == subcontractorId);

            dbContext.Set<OrderV2SubcontractorEntity>().Add(new OrderV2SubcontractorEntity
            {
                Id = subcontractorId,
                ContractorAccountId = subcontractor.ContractorAccountId,
                FirstName = subcontractor.FirstName,
                LastName = subcontractor.LastName,
                Phone = subcontractor.Phone,
                Email = subcontractor.Email,
                AccountId = null,
                PasswordHash = passwordHasher.HashPassword(subcontractor.Password),
                IsActive = subcontractor.IsActive,
                CreatedAt = DateTimeOffset.UtcNow,
            });
        }

        foreach (var worker in request.Workers)
        {
            if (!IsContractorRole(worker.ContractorRole))
                return Failure("INVALID_ORDERS_V2_CONTRACTOR_ROLE");

            if (string.IsNullOrWhiteSpace(worker.Email))
                return Failure("MISSING_ORDERS_V2_WORKER_EMAIL");

            if (!TrySeedId(worker.Id, out var workerId))
                return Failure("INVALID_ORDERS_V2_WORKER_ID");

            await dbContext.Set<OrderV2WorkerEntity>()
                .Where(x => x.Id == workerId)
                .ExecuteDeleteAsync(cancellationToken);
            DetachTrackedEntries<OrderV2WorkerEntity>(x => x.Id == workerId);

            dbContext.Set<OrderV2WorkerEntity>().Add(new OrderV2WorkerEntity
            {
                Id = workerId,
                ContractorAccountId = worker.ContractorAccountId,
                SubcontractorId = null,
                FirstName = worker.FirstName,
                LastName = worker.LastName,
                Phone = worker.Phone,
                Email = NormalizeEmail(worker.Email),
                PasswordHash = null,
                IsActive = worker.IsActive,
                CreatedAt = DateTimeOffset.UtcNow,
            });
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return null;
    }

    public Task<OrdersTestSeedFailure?> SeedForemanWorkDocumentation(
        Guid orderId,
        OrdersForemanWorkDocumentationTestScenario scenario,
        CancellationToken cancellationToken)
        => foremanWorkDocumentationSeeder.Seed(orderId, scenario, cancellationToken);

    public async Task<OrdersTestSeedFailure?> ForceOrderStatus(
        Guid orderId,
        string businessStatus,
        string? formStage,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(businessStatus))
            return Failure("INVALID_ORDERS_V2_BUSINESS_STATUS", "businessStatus", "Business status is required.");

        var normalizedBusinessStatus = businessStatus.Trim();
        if (!AllowedBusinessStatuses.Contains(normalizedBusinessStatus))
            return Failure("INVALID_ORDERS_V2_BUSINESS_STATUS", "businessStatus", "Unsupported order business status.");

        var normalizedFormStage = string.IsNullOrWhiteSpace(formStage)
            ? InferFormStage(normalizedBusinessStatus)
            : formStage.Trim();
        if (!AllowedFormStages.Contains(normalizedFormStage))
            return Failure("INVALID_ORDERS_V2_FORM_STAGE", "formStage", "Unsupported order form stage.");

        var order = await dbContext.Set<OrderV2OrderEntity>()
            .SingleOrDefaultAsync(x => x.Id == orderId, cancellationToken);
        if (order is null)
            return Failure("ORDER_NOT_FOUND");

        order.BusinessStatus = normalizedBusinessStatus;
        order.FormStage = normalizedFormStage;
        order.UpdatedAt = DateTimeOffset.UtcNow;

        await dbContext.SaveChangesAsync(cancellationToken);
        return null;
    }

    private async Task ReplaceActorProfile(
        Guid accountId,
        string ordersRole,
        Guid tenantAccountId,
        bool isActive,
        string? firstName,
        string? lastName,
        string? phone,
        string? email,
        CancellationToken cancellationToken)
    {
        await dbContext.Set<OrderV2ActorProfileEntity>()
            .Where(x => x.AccountId == accountId)
            .ExecuteDeleteAsync(cancellationToken);
        DetachTrackedEntries<OrderV2ActorProfileEntity>(x => x.AccountId == accountId);

        dbContext.Set<OrderV2ActorProfileEntity>().Add(new OrderV2ActorProfileEntity
        {
            AccountId = accountId,
            OrdersRole = ordersRole,
            TenantAccountId = tenantAccountId,
            FirstName = NormalizeOptionalText(firstName),
            LastName = NormalizeOptionalText(lastName),
            Phone = NormalizeOptionalText(phone),
            Email = NormalizeOptionalText(email)?.ToLowerInvariant(),
            IsActive = isActive,
            CreatedAt = DateTimeOffset.UtcNow,
        });
    }

    private static bool IsClientRole(string role)
        => string.Equals(role, "Client", StringComparison.Ordinal);

    private static bool IsContractorRole(string role)
        => string.Equals(role, "Contractor", StringComparison.Ordinal);

    private static bool TrySeedId(string? rawId, out Guid id)
    {
        if (string.IsNullOrWhiteSpace(rawId))
        {
            id = Guid.NewGuid();
            return true;
        }

        return Guid.TryParse(rawId, out id);
    }

    private static string NormalizeEmail(string email)
        => email.Trim().ToLowerInvariant();

    private static string? NormalizeOptionalText(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private void DetachTrackedEntries<TEntity>(Func<TEntity, bool> predicate)
        where TEntity : class
    {
        var entries = dbContext.ChangeTracker
            .Entries<TEntity>()
            .Where(x => x.State != EntityState.Detached && predicate(x.Entity))
            .ToList();

        foreach (var entry in entries)
            entry.State = EntityState.Detached;
    }

    private static OrdersTestSeedFailure Failure(string code)
        => new(code);

    private static OrdersTestSeedFailure Failure(string code, string field, string message)
        => new(code, field, message);

    private static string InferFormStage(string businessStatus)
        => businessStatus switch
        {
            "Draft" => "Inicjalizacja",
            "DoUzupelnienia" or "Gotowe72h" or "Kara72h" => "ZbieranieInformacji",
            "WRealizacji" => "WRealizacji",
            _ => "WystawianieFaktury",
        };
}
