using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Time;
using Remodul.SharedKernel.Validation;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersCreateOrderCommandHandlerEf(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IOrderDateAvailabilityAccessRepository orderDateAvailabilityAccessRepository,
    TestClock clock)
{
    private const string OrderNumberAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IOrderDateAvailabilityAccessRepository _orderDateAvailabilityAccessRepository = orderDateAvailabilityAccessRepository;
    private readonly TestClock _clock = clock;

    public async Task<OrdersUseCaseResult> CreateOrder(
        string orderType,
        Guid executorCompanyId,
        Guid partnerId,
        string location,
        string sapNumber,
        string executionDate,
        bool? exceptionMode,
        string? exceptionJustification,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Specjalista)
        {
            return new OrdersUseCaseResult.Forbidden(
                Results.Json(
                    new
                    {
                        code = "PERMISSION_DENIED",
                        fieldErrors = new[]
                        {
                            new { field = "resource", message = "orders" },
                            new { field = "action", message = "create" },
                            new { field = "role", message = actor.RoleWire },
                        },
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        var validationErrors = OrdersV2ValidationRules.ValidateCreateOrderRequest(
            orderType,
            executorCompanyId,
            partnerId,
            location,
            sapNumber,
            executionDate,
            exceptionMode,
            exceptionJustification);

        var parsedExecutionDate = DateOnly.MinValue;
        if (validationErrors.All(x => x.Field != "executionDate"))
        {
            DateOnly.TryParseExact(
                executionDate,
                "yyyy-MM-dd",
                null,
                System.Globalization.DateTimeStyles.None,
                out parsedExecutionDate);
        }

        if (validationErrors.Count > 0)
            return BadRequest("VALIDATION_REQUIRED_FIELD", validationErrors.ToArray());

        var contractor = await _iamOrdersAccountManagementPort.GetById(executorCompanyId, ct);
        var contractorExists = contractor is { IsActive: true, Role: "Contractor" };
        if (!contractorExists)
            return TenantScopeViolation(actor, "orders", "create");

        var hasPartnership = await _orderDateAvailabilityAccessRepository.HasActivePartnership(
            actor.TenantAccountId,
            executorCompanyId,
            ct);
        if (!hasPartnership)
            return TenantScopeViolation(actor, "orders", "create");

        var partnerProfile = await _db.Set<OrderV2ActorProfileEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.OrdersRole == "Partner"
                     && x.TenantAccountId == actor.TenantAccountId
                     && x.AccountId == partnerId
                     && x.IsActive,
                ct);
        var partnerAccount = partnerProfile is null
            ? null
            : await _iamOrdersAccountManagementPort.GetById(partnerProfile.AccountId, ct);
        var partnerActive = partnerProfile is not null && partnerAccount is { IsActive: true };
        if (!partnerActive)
            return Conflict("VALIDATION_PARTNER_INACTIVE");

        var today = _clock.GetToday();
        if (parsedExecutionDate < today)
            return BadRequest("VALIDATION_EXECUTION_DATE_NOT_ALLOWED", ("executionDate", "Date cannot be in the past."));

        var activeContractRules = await _orderDateAvailabilityAccessRepository.GetActiveContractRules(
            actor.TenantAccountId,
            executorCompanyId,
            ct);
        if (activeContractRules is null)
        {
            return BadRequest(
                "VALIDATION_ACTIVE_CONTRACT_REQUIRED",
                ("executorCompanyId", "Active contract is required."));
        }

        var resolvedExceptionMode = parsedExecutionDate < today.AddDays(activeContractRules.LeadTimeDays);

        var order = new OrderV2OrderEntity
        {
            Id = Guid.NewGuid(),
            OrderNumber = GenerateOrderNumber(today),
            OrderType = CommonInputValidation.Normalize(orderType),
            Location = CommonInputValidation.Normalize(location),
            ClientAccountId = actor.TenantAccountId,
            ContractorAccountId = executorCompanyId,
            CreatedBySpecialistAccountId = actor.AccountId,
            PartnerId = partnerId,
            ExecutionDate = parsedExecutionDate,
            FormStage = "Inicjalizacja",
            BusinessStatus = "Draft",
            ExceptionMode = resolvedExceptionMode,
            ExceptionJustification = resolvedExceptionMode
                ? "AUTO_LEAD_TIME_LT_7_DAYS"
                : string.IsNullOrWhiteSpace(exceptionJustification) ? null : CommonInputValidation.Normalize(exceptionJustification),
            Penalty72hApplied = false,
            CreatedAt = DateTimeOffset.UtcNow,
        };

        _db.Set<OrderV2OrderEntity>().Add(order);
        AddHistory(order.Id, actor, "OrderCreated", new
        {
            orderType = order.OrderType,
            executionDate = order.ExecutionDate.ToString("yyyy-MM-dd"),
            location = CommonInputValidation.Normalize(location),
            sapNumber = CommonInputValidation.Normalize(sapNumber),
            partnerId = partnerId,
            specialistAccountId = actor.AccountId,
        });

        if (resolvedExceptionMode)
            AddHistory(order.Id, actor, "OrderEnteredExceptionMode");

        await _db.SaveChangesAsync(ct);

        var response = new CreateOrderStateResponse(
            OrderId: order.Id,
            OrderNumber: order.OrderNumber,
            FormStage: order.FormStage,
            BusinessStatus: order.BusinessStatus,
            ExceptionMode: order.ExceptionMode,
            AwaitingExceptionDecision: order.ExceptionMode,
            CreatedBySpecialist: OrderSpecialistAccountProjection.Build(await _iamOrdersAccountManagementPort.GetById(actor.AccountId, ct)),
            StageData: null);

        return new OrdersUseCaseResult.Success(Results.Created($"/api/orders-v2/orders/{order.Id}", response));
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
            PayloadJson = payload is null ? null : System.Text.Json.JsonSerializer.Serialize(payload),
        });
    }

    private static string GenerateOrderNumber(DateOnly today)
    {
        Span<byte> randomBytes = stackalloc byte[8];
        RandomNumberGenerator.Fill(randomBytes);

        Span<char> suffix = stackalloc char[8];
        for (var i = 0; i < suffix.Length; i++)
            suffix[i] = OrderNumberAlphabet[randomBytes[i] % OrderNumberAlphabet.Length];

        return $"ZLV2-{today:yyyyMMdd}-{new string(suffix)}";
    }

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

    private static OrdersUseCaseResult BadRequest(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status400BadRequest));

    private sealed record CreateOrderStateResponse(
        Guid OrderId,
        string OrderNumber,
        string FormStage,
        string BusinessStatus,
        bool ExceptionMode,
        bool AwaitingExceptionDecision,
        OrderSpecialistAccountResponse? CreatedBySpecialist,
        object? StageData);
}
