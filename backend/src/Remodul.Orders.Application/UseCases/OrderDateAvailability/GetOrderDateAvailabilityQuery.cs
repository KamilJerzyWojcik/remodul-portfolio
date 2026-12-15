using MediatR;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;

namespace Remodul.Orders.Application.UseCases.OrderDateAvailability;

public sealed record GetOrderDateAvailabilityQuery(
    OrdersV2ActorContext? Actor,
    Guid ExecutorCompanyId,
    string From,
    string To) : IRequest<GetOrderDateAvailabilityResult>;

public sealed record GetOrderDateAvailabilityResult(
    bool IsForbidden,
    bool IsTenantScopeViolation,
    string? Role,
    IReadOnlyList<(string Field, string Message)> ValidationErrors,
    OrderDateAvailabilityPayload? Payload);

public sealed record OrderDateAvailabilityPayload(
    string CurrentDate,
    string? SuggestedDate,
    IReadOnlyList<string> DisabledDates,
    IReadOnlyList<OrderDateAvailabilityReason> Reasons);

public sealed record OrderDateAvailabilityReason(string Date, IReadOnlyList<string> Codes);

public sealed class GetOrderDateAvailabilityQueryHandler(
    IOrderDateAvailabilityAccessRepository accessRepository,
    IOrdersClock clock)
    : IRequestHandler<GetOrderDateAvailabilityQuery, GetOrderDateAvailabilityResult>
{
    public async Task<GetOrderDateAvailabilityResult> Handle(GetOrderDateAvailabilityQuery request, CancellationToken cancellationToken)
    {
        if (request.Actor is null || request.Actor.OrdersRole != "Specjalista")
            return new(true, false, request.Actor?.OrdersRole ?? "Unknown", [], null);

        var validationErrors = Validate(request.ExecutorCompanyId, request.From, request.To, out var parsedFrom, out var parsedTo);
        if (validationErrors.Count > 0)
            return new(false, false, request.Actor.OrdersRole, validationErrors, null);

        var hasPartnership = await accessRepository.HasActivePartnership(request.Actor.TenantAccountId, request.ExecutorCompanyId, cancellationToken);
        if (!hasPartnership)
            return new(false, true, request.Actor.OrdersRole, [], null);

        var activeContractRules = await accessRepository.GetActiveContractRules(request.Actor.TenantAccountId, request.ExecutorCompanyId, cancellationToken);
        var today = clock.GetToday();
        var currentDate = today.ToString("yyyy-MM-dd");
        if (activeContractRules is null)
            return new(false, false, request.Actor.OrdersRole, [], new OrderDateAvailabilityPayload(currentDate, request.From, [], []));

        var leadTimeBoundary = today.AddDays(activeContractRules.LeadTimeDays);
        var disabledDates = new List<string>();
        var reasons = new List<OrderDateAvailabilityReason>();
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
                reasons.Add(new OrderDateAvailabilityReason(value, codes));
            }
            else if (suggestedDate is null)
            {
                suggestedDate = date.ToString("yyyy-MM-dd");
            }

            date = date.AddDays(1);
        }

        return new(false, false, request.Actor.OrdersRole, [], new OrderDateAvailabilityPayload(currentDate, suggestedDate, disabledDates, reasons));
    }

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
