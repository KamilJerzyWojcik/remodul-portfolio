using Microsoft.AspNetCore.Http;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using static Remodul.Orders.Infrastructure.Persistence.PlanningCalendarPayloadReader;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersPlanningCalendarReadAdapter(
    PlanningCalendarScopeQueryBuilder scopeQueryBuilder,
    PlanningCalendarRowsReader planningCalendarRowsReader,
    CoordinatorBoardRowsReader coordinatorBoardRowsReader,
    CoordinatorCroBoardRowsReader coordinatorCroBoardRowsReader,
    IOrdersClock clock)
    : IOrdersPlanningCalendarReadPort
{
    private readonly PlanningCalendarScopeQueryBuilder _scopeQueryBuilder = scopeQueryBuilder;
    private readonly PlanningCalendarRowsReader _planningCalendarRowsReader = planningCalendarRowsReader;
    private readonly CoordinatorBoardRowsReader _coordinatorBoardRowsReader = coordinatorBoardRowsReader;
    private readonly CoordinatorCroBoardRowsReader _coordinatorCroBoardRowsReader = coordinatorCroBoardRowsReader;
    private readonly IOrdersClock _clock = clock;

    public async Task<OrdersUseCaseResult> GetPlanningCalendar(
        OrdersActorContext actor,
        string from,
        string to,
        CancellationToken ct)
    {
        if (!TryParseDate(from, out var fromDate))
            return Validation("from", "Expected format: yyyy-MM-dd.");

        if (!TryParseDate(to, out var toDate))
            return Validation("to", "Expected format: yyyy-MM-dd.");

        if (toDate < fromDate)
            return Validation("to", "Must be greater than or equal to from.");

        if (toDate.DayNumber - fromDate.DayNumber > 366)
            return Validation("to", "Range exceeds maximum window.");

        var query = await _scopeQueryBuilder.BuildScopedOrdersQuery(actor, ct);
        query = query.Where(x => x.ExecutionDate >= fromDate && x.ExecutionDate <= toDate);

        var rows = await _planningCalendarRowsReader.GetRows(query, ct);
        return new OrdersUseCaseResult.Success(rows);
    }

    public async Task<OrdersUseCaseResult> GetCoordinatorBoard(
        OrdersActorContext actor,
        string from,
        int days,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return Forbidden();

        if (!TryParseDate(from, out var fromDate))
            return Validation("from", "Expected format: yyyy-MM-dd.");

        var safeDays = Math.Clamp(days, 1, 31);
        var toDate = fromDate.AddDays(safeDays - 1);

        var query = await _scopeQueryBuilder.BuildScopedOrdersQuery(actor, ct);
        query = query.Where(x => x.ExecutionDate >= fromDate && x.ExecutionDate <= toDate);

        var rows = await _coordinatorBoardRowsReader.GetRows(query, _clock.GetToday(), ct);
        return new OrdersUseCaseResult.Success(rows);
    }

    public async Task<OrdersUseCaseResult> GetPlanningCalendarFuture(
        OrdersActorContext actor,
        string from,
        int? limit,
        CancellationToken ct)
    {
        if (!TryParseDate(from, out var fromDate))
            return Validation("from", "Expected format: yyyy-MM-dd.");

        var safeLimit = Math.Clamp(limit ?? 200, 1, 500);
        var toDate = fromDate.AddDays(365);

        var query = await _scopeQueryBuilder.BuildScopedOrdersQuery(actor, ct);
        query = query.Where(x => x.ExecutionDate >= fromDate && x.ExecutionDate <= toDate);

        var rows = await _planningCalendarRowsReader.GetRows(query, ct);
        return new OrdersUseCaseResult.Success(rows.Take(safeLimit).ToList());
    }

    public async Task<OrdersUseCaseResult> GetCoordinatorCroBoard(
        OrdersActorContext actor,
        string from,
        string to,
        CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return Forbidden();

        if (!TryParseDate(from, out var fromDate))
            return Validation("from", "Expected format: yyyy-MM-dd.");

        if (!TryParseDate(to, out var toDate))
            return Validation("to", "Expected format: yyyy-MM-dd.");

        if (toDate < fromDate)
            return Validation("to", "Must be greater than or equal to from.");

        if (toDate.DayNumber - fromDate.DayNumber > 366)
            return Validation("to", "Range exceeds maximum window.");

        var query = await _scopeQueryBuilder.BuildScopedOrdersQuery(actor, ct);
        query = query.Where(x => x.ExecutionDate >= fromDate && x.ExecutionDate <= toDate);

        var rows = await _coordinatorCroBoardRowsReader.GetRows(query, ct);
        var totalKg = rows
            .Select(row => TryParseKg(row.QuantityKg))
            .Where(value => value.HasValue)
            .Sum(value => value!.Value);

        return new OrdersUseCaseResult.Success(new
        {
            rows = rows.Select(row => (object)new
            {
                row.OrderId,
                row.OrderNumber,
                row.ExecutionDate,
                row.LocationLabel,
                row.Status,
                row.QuantityKg,
            }).ToList(),
            summary = new
            {
                totalKg = FormatKg(totalKg),
            },
        });
    }

    private static OrdersUseCaseResult Forbidden()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult Validation(string field, string message)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = new[] { new { field, message } },
                },
                statusCode: StatusCodes.Status400BadRequest));
}
