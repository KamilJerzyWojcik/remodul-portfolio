using Microsoft.AspNetCore.Http;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrdersPlanningReadAdapter(
    IOrdersPlanningCalendarReadPort planningCalendarReadPort,
    IOrdersClock clock,
    IOrderDateAvailabilityAccessRepository dateAvailabilityAccessRepository)
    : IOrdersPlanningQueryPort
{
    private readonly IOrdersPlanningCalendarReadPort _planningCalendarReadPort = planningCalendarReadPort;
    private readonly IOrdersClock _clock = clock;
    private readonly IOrderDateAvailabilityAccessRepository _dateAvailabilityAccessRepository = dateAvailabilityAccessRepository;

    public async Task<OrdersUseCaseResult> GetOrderDateAvailability(Guid executorCompanyId, string from, string to, OrdersActorContext actor, CancellationToken ct)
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

        var validationErrors = Validate(executorCompanyId, from, to, out var parsedFrom, out var parsedTo);
        if (validationErrors.Count > 0)
        {
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_REQUIRED_FIELD",
                        fieldErrors = validationErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                    },
                    statusCode: StatusCodes.Status400BadRequest));
        }

        var hasPartnership = await _dateAvailabilityAccessRepository.HasActivePartnership(actor.TenantAccountId, executorCompanyId, ct);
        if (!hasPartnership)
        {
            return new OrdersUseCaseResult.TenantScopeViolation(
                Results.Json(
                    new
                    {
                        code = "TENANT_SCOPE_VIOLATION",
                        fieldErrors = Array.Empty<object>(),
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        var activeContractRules = await _dateAvailabilityAccessRepository.GetActiveContractRules(actor.TenantAccountId, executorCompanyId, ct);
        if (activeContractRules is null)
        {
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_ACTIVE_CONTRACT_REQUIRED",
                        fieldErrors = new[] { new { field = "executorCompanyId", message = "Active contract is required." } },
                    },
                    statusCode: StatusCodes.Status400BadRequest));
        }

        var today = _clock.GetToday();
        var leadTimeBoundary = today.AddDays(activeContractRules.LeadTimeDays);
        var disabledDates = new List<string>();
        var reasons = new List<object>();
        string? suggestedDate = null;

        var date = parsedFrom;
        while (date <= parsedTo)
        {
            var codes = new List<string>();
            if (date < leadTimeBoundary)
                codes.Add("leadTime");

            if (codes.Count > 0)
            {
                var value = date.ToString("yyyy-MM-dd");
                disabledDates.Add(value);
                reasons.Add(new { date = value, codes });
            }
            else if (suggestedDate is null)
            {
                suggestedDate = date.ToString("yyyy-MM-dd");
            }

            date = date.AddDays(1);
        }

        return new OrdersUseCaseResult.Success(new
        {
            CurrentDate = today.ToString("yyyy-MM-dd"),
            SuggestedDate = suggestedDate,
            DisabledDates = disabledDates,
            Reasons = reasons,
        });
    }

    public Task<OrdersUseCaseResult> GetPlanningCalendar(OrdersActorContext actor, string from, string to, CancellationToken ct)
        => _planningCalendarReadPort.GetPlanningCalendar(actor, from, to, ct);

    public Task<OrdersUseCaseResult> GetCoordinatorBoard(OrdersActorContext actor, string from, int days, CancellationToken ct)
        => _planningCalendarReadPort.GetCoordinatorBoard(actor, from, days, ct);

    public Task<OrdersUseCaseResult> GetCoordinatorCroBoard(OrdersActorContext actor, string from, string to, CancellationToken ct)
        => _planningCalendarReadPort.GetCoordinatorCroBoard(actor, from, to, ct);

    public Task<OrdersUseCaseResult> GetPlanningCalendarFuture(OrdersActorContext actor, string from, int? limit, CancellationToken ct)
        => _planningCalendarReadPort.GetPlanningCalendarFuture(actor, from, limit, ct);

    private static List<(string Field, string Message)> Validate(Guid executorCompanyId, string from, string to, out DateOnly parsedFrom, out DateOnly parsedTo)
    {
        parsedFrom = default;
        parsedTo = default;

        if (executorCompanyId == Guid.Empty)
            return [("executorCompanyId", "Required.")];

        if (!DateOnly.TryParseExact(from, "yyyy-MM-dd", null, System.Globalization.DateTimeStyles.None, out parsedFrom))
            return [("from", "Expected format: yyyy-MM-dd.")];

        if (!DateOnly.TryParseExact(to, "yyyy-MM-dd", null, System.Globalization.DateTimeStyles.None, out parsedTo))
            return [("to", "Expected format: yyyy-MM-dd.")];

        if (parsedTo < parsedFrom)
            return [("to", "Must be greater than or equal to from.")];

        if (parsedTo.DayNumber - parsedFrom.DayNumber > 93)
            return [("to", "Range exceeds maximum window.")];

        return [];
    }

}
