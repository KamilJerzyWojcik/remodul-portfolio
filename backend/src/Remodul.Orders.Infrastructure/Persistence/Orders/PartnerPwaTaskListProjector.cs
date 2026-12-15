using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class PartnerPwaTaskListProjector
{
    private const string ActiveStatus = "active";
    private const string CompletedStatus = "completed";
    private const string ApprovedDecision = "approved";

    public static PartnerPwaTasksListResponse Project(
        IReadOnlyList<PartnerPwaTaskOrderProjection> orders,
        IReadOnlyList<PartnerPwaTaskAfterDecisionProjection> afterDecisions,
        IReadOnlySet<Guid> confirmedAfterOrderIds,
        IReadOnlySet<Guid> approvedModernizationProtocolOrderIds)
    {
        var latestDecisionsByOrderId = afterDecisions
            .GroupBy(decision => decision.OrderId)
            .ToDictionary(
                group => group.Key,
                group => group
                    .OrderByDescending(decision => decision.OccurredAt)
                    .ThenByDescending(decision => decision.EntryId)
                    .First());

        var active = new List<PartnerPwaTaskListItemResponse>();
        var completed = new List<CompletedPartnerTaskProjection>();

        foreach (var order in orders)
        {
            var partnerAfterCompletedAt = ResolveApprovedDecisionAt(order.OrderId, latestDecisionsByOrderId);
            var partnerAfterCompleted = partnerAfterCompletedAt.HasValue || confirmedAfterOrderIds.Contains(order.OrderId);
            var modernizationProtocolApproved = approvedModernizationProtocolOrderIds.Contains(order.OrderId);
            if (partnerAfterCompleted && modernizationProtocolApproved)
            {
                completed.Add(new CompletedPartnerTaskProjection(
                    new PartnerPwaTaskListItemResponse(
                        order.OrderId,
                        order.OrderNumber,
                        order.Address,
                        CompletedStatus,
                        partnerAfterCompletedAt?.ToString("O")),
                    partnerAfterCompletedAt));
                continue;
            }

            active.Add(new PartnerPwaTaskListItemResponse(
                order.OrderId,
                order.OrderNumber,
                order.Address,
                ActiveStatus,
                CompletedAt: null));
        }

        return new PartnerPwaTasksListResponse(
            active,
            completed
                .OrderByDescending(task => task.CompletedAt.HasValue)
                .ThenByDescending(task => task.CompletedAt)
                .ThenBy(task => task.Item.OrderNumber)
                .Select(task => task.Item)
                .ToList());
    }

    private static DateTimeOffset? ResolveApprovedDecisionAt(
        Guid orderId,
        IReadOnlyDictionary<Guid, PartnerPwaTaskAfterDecisionProjection> latestDecisionsByOrderId)
    {
        if (latestDecisionsByOrderId.TryGetValue(orderId, out var decision))
        {
            var decisionValue = OrdersV2PayloadRules.ReadPayloadString(
                OrdersV2PayloadRules.ParsePayload(decision.PayloadJson),
                "decision");
            return string.Equals(decisionValue, ApprovedDecision, StringComparison.OrdinalIgnoreCase)
                ? decision.OccurredAt
                : null;
        }

        return null;
    }

    private sealed record CompletedPartnerTaskProjection(
        PartnerPwaTaskListItemResponse Item,
        DateTimeOffset? CompletedAt);
}

internal sealed record PartnerPwaTaskOrderProjection(
    Guid OrderId,
    string OrderNumber,
    string Address);

internal sealed record PartnerPwaTaskAfterDecisionProjection(
    Guid EntryId,
    Guid OrderId,
    DateTimeOffset OccurredAt,
    string? PayloadJson);
