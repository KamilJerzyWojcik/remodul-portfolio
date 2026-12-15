using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class ForemanPwaTasksQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService)
{
    private static readonly string DoneStepWire = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStep.Done);
    private static readonly string ConfirmedStatusWire = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStepStatus.Confirmed);

    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;

    public async Task<OrdersUseCaseResult> List(OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Pracownik)
            return PermissionDenied();

        var worker = await _scopeService.ResolveCurrentWorker(actor, ct);
        if (worker is null)
        {
            return new OrdersUseCaseResult.Success(Results.Ok(Array.Empty<ForemanPwaTaskListItemResponse>()));
        }

        var rows = await BuildScopedQuery(actor.TenantAccountId, worker.Id)
            .OrderBy(order => order.ExecutionDate)
            .ThenBy(order => order.OrderNumber)
            .Select(order => new ForemanPwaTaskListRow(
                order.Id,
                order.OrderNumber,
                order.OrderType,
                order.ExecutionDate,
                order.Location))
            .ToListAsync(ct);

        var response = rows
            .Select(row => new ForemanPwaTaskListItemResponse(
                row.OrderId,
                row.OrderNumber,
                row.OrderType,
                row.ExecutionDate.ToString("yyyy-MM-dd"),
                row.Location ?? string.Empty))
            .ToList();

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    public async Task<OrdersUseCaseResult> Get(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Pracownik)
            return PermissionDenied();

        var orderExists = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .AnyAsync(order => order.Id == orderId, ct);
        if (!orderExists)
            return OrderNotFound();

        var worker = await _scopeService.ResolveCurrentWorker(actor, ct);
        if (worker is null)
            return TenantScopeViolation(actor);

        var row = await (
            from order in BuildScopedQuery(actor.TenantAccountId, worker.Id)
            where order.Id == orderId
            join partner in _db.Set<OrderV2PartnerContactEntity>().AsNoTracking()
                on order.PartnerId equals partner.AccountId into partnerContacts
            from partner in partnerContacts
                .Where(contact => contact.TenantAccountId == order.ClientAccountId && contact.IsActive)
                .DefaultIfEmpty()
            select new ForemanPwaTaskDetailRow(
                order.Id,
                order.OrderNumber,
                order.OrderType,
                order.ExecutionDate,
                order.Location,
                partner != null ? partner.FirstName : null,
                partner != null ? partner.LastName : null,
                partner != null ? partner.Phone : null))
            .SingleOrDefaultAsync(ct);

        if (row is null)
            return TenantScopeViolation(actor);

        var response = new ForemanPwaTaskDetailResponse(
            row.OrderId,
            row.OrderNumber,
            row.OrderType,
            row.ExecutionDate.ToString("yyyy-MM-dd"),
            row.Location ?? string.Empty,
            BuildPartnerName(row.PartnerFirstName, row.PartnerLastName),
            NormalizeOptional(row.PartnerPhone));

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private IQueryable<OrderV2OrderEntity> BuildScopedQuery(Guid contractorAccountId, Guid workerId)
        => from order in _db.Set<OrderV2OrderEntity>().AsNoTracking()
           join assignment in _db.Set<OrderV2MobileAssignmentEntity>().AsNoTracking()
               on new { order.Id, order.ContractorAccountId }
               equals new { Id = assignment.OrderId, assignment.ContractorAccountId }
           join workflowState in _db.Set<OrderV2ForemanWorkflowStateEntity>().AsNoTracking()
               on order.Id equals workflowState.OrderId into workflowStates
           from workflowState in workflowStates.DefaultIfEmpty()
           where order.ContractorAccountId == contractorAccountId
                 && order.BusinessStatus == OrderStatusMapper.ToWire(OrderStatus.WRealizacji)
                 && assignment.AssignmentType == "Worker"
                 && assignment.WorkerId == workerId
                 && (workflowState == null
                     || workflowState.CurrentStep != DoneStepWire
                     || workflowState.AfterStatus != ConfirmedStatusWire)
           select order;

    private static OrdersUseCaseResult PermissionDenied()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult OrderNotFound()
        => new OrdersUseCaseResult.NotFound(
            Results.Json(
                new
                {
                    code = "ORDER_NOT_FOUND",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = "orders" },
                        new { field = "action", message = "read" },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static string? BuildPartnerName(string? firstName, string? lastName)
    {
        var parts = new[] { NormalizeOptional(firstName), NormalizeOptional(lastName) }
            .Where(value => !string.IsNullOrWhiteSpace(value));
        var fullName = string.Join(" ", parts);
        return string.IsNullOrWhiteSpace(fullName) ? null : fullName;
    }

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private sealed record ForemanPwaTaskListRow(
        Guid OrderId,
        string OrderNumber,
        string OrderType,
        DateOnly ExecutionDate,
        string? Location);

    private sealed record ForemanPwaTaskDetailRow(
        Guid OrderId,
        string OrderNumber,
        string OrderType,
        DateOnly ExecutionDate,
        string? Location,
        string? PartnerFirstName,
        string? PartnerLastName,
        string? PartnerPhone);
}
