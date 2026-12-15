using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class EfOrderForemanActionNotificationAdapter(
    DbContext db,
    OrderActionPushNotifier orderActionPushNotifier,
    WarehousemanTaskStateReader warehousemanTaskStateReader,
    WarehousemanReceiptGateReader warehousemanReceiptGateReader)
    : IOrderForemanActionNotificationPort
{
    public async Task NotifyPartnerBeforeReviewPending(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        var order = await LoadOrder(orderId, ct);
        if (order is null)
            return;

        await orderActionPushNotifier.NotifyPartner(
            order,
            "PartnerBeforeReviewPending",
            "Sprawdz zdjecia przed pracami",
            $"/tasks/{order.Id}/review/before",
            historyEntryId.ToString("D"),
            new Dictionary<string, string?> { ["flow"] = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStep.Before) },
            ct);
    }

    public async Task NotifyPartnerAfterReviewPending(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        var order = await LoadOrder(orderId, ct);
        if (order is null)
            return;

        await orderActionPushNotifier.NotifyPartner(
            order,
            "PartnerAfterReviewPending",
            "Sprawdz zdjecia po pracach",
            $"/tasks/{order.Id}/review/after",
            historyEntryId.ToString("D"),
            new Dictionary<string, string?> { ["flow"] = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStep.After) },
            ct);
    }

    // Slice 6 — partner is pinged once when the coordinator generates the
    // modernization protocol. The deep link drops them on the task details
    // page where the new PartnerModernizationProtocolSection hosts the
    // signed-upload CTA.
    public async Task NotifyPartnerProtocolToSign(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        var order = await LoadOrder(orderId, ct);
        if (order is null)
            return;

        await orderActionPushNotifier.NotifyPartner(
            order,
            "PartnerProtocolToSignPending",
            "Protokol do podpisu",
            $"/tasks/{order.Id}",
            historyEntryId.ToString("D"),
            new Dictionary<string, string?> { ["flow"] = "modernization_protocol" },
            ct);
    }

    public async Task NotifyForemanBeforeDecision(Guid orderId, Guid historyEntryId, string decision, CancellationToken ct)
    {
        var order = await LoadOrder(orderId, ct);
        if (order is null)
            return;

        var approved = ForemanWorkflowVocabularyWireMapper.TryParseDecision(decision, out var parsedDecision)
                       && parsedDecision == ForemanDecision.Approved;
        await orderActionPushNotifier.NotifyForeman(
            order,
            approved ? "ForemanBeforeApproved" : "ForemanBeforeRejected",
            approved ? "Mozesz kontynuowac prace" : "Popraw zdjecia przed pracami",
            approved ? $"/tasks/{order.Id}/workflow/during" : $"/tasks/{order.Id}/workflow/start-work",
            historyEntryId.ToString("D"),
            new Dictionary<string, string?> { ["flow"] = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStep.Before) },
            ct);
    }

    public async Task NotifyForemanAfterDecision(Guid orderId, Guid historyEntryId, string decision, CancellationToken ct)
    {
        var order = await LoadOrder(orderId, ct);
        if (order is null)
            return;

        var approved = ForemanWorkflowVocabularyWireMapper.TryParseDecision(decision, out var parsedDecision)
                       && parsedDecision == ForemanDecision.Approved;
        await orderActionPushNotifier.NotifyForeman(
            order,
            approved ? "ForemanAfterApproved" : "ForemanAfterRejected",
            approved ? "Sfinalizuj prace" : "Popraw zdjecia po pracach",
            approved ? $"/tasks/{order.Id}/workflow/after/finalize" : $"/tasks/{order.Id}/workflow/after",
            historyEntryId.ToString("D"),
            new Dictionary<string, string?> { ["flow"] = OrderForemanWorkflowWireMapper.ToWire(ForemanWorkflowStep.After) },
            ct);
    }

    public async Task NotifyWarehousemanReceiptReady(Guid orderId, Guid historyEntryId, CancellationToken ct)
    {
        var order = await LoadOrder(orderId, ct);
        if (order is null)
            return;

        var assignment = await warehousemanTaskStateReader.GetCurrentAssignment(order.Id, ct);
        if (assignment?.WarehousemanId is null || !assignment.WarehouseTransportRequired)
            return;

        var readyObjectIds = new List<Guid>();
        var objectIds = await db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == order.Id && x.ContractorAccountId == order.ContractorAccountId && x.TransportToWarehouse)
            .OrderBy(x => x.Sequence)
            .ThenBy(x => x.CreatedAt)
            .Select(x => x.Id)
            .ToListAsync(ct);

        foreach (var objectId in objectIds)
        {
            var gate = await warehousemanReceiptGateReader.Load(order.Id, objectId, ct);
            if (string.Equals(gate.Status, "ready", StringComparison.Ordinal))
                readyObjectIds.Add(objectId);
        }

        if (readyObjectIds.Count == 0)
            return;

        var data = new Dictionary<string, string?> { ["flow"] = "warehouse_receipt" };
        var url = $"/tasks/{order.Id}";
        if (readyObjectIds.Count == 1)
        {
            var objectId = readyObjectIds[0].ToString("D");
            data["objectId"] = objectId;
            url = $"/tasks/{order.Id}/objects/{objectId}";
        }

        await orderActionPushNotifier.NotifyWarehouseman(
            order,
            assignment.WarehousemanId.Value,
            "WarehousemanReceiptReady",
            "Mozesz odebrac obiekt",
            url,
            historyEntryId.ToString("D"),
            data,
            ct);
    }

    private Task<OrderV2OrderEntity?> LoadOrder(Guid orderId, CancellationToken ct)
        => db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
}
