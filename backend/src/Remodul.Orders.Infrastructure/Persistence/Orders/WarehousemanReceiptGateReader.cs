using System.Text.Json;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class WarehousemanReceiptGateReader(
    ForemanDuringMediaReader foremanDuringMediaReader,
    IOrderForemanHistoryStore foremanHistoryStore,
    DuringObjectTopologyReader duringObjectTopologyReader)
{
    private static readonly string[] RequiredForemanShotKeys = ["front", "left", "right", "back"];

    private readonly ForemanDuringMediaReader _foremanDuringMediaReader = foremanDuringMediaReader;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private readonly DuringObjectTopologyReader _duringObjectTopologyReader = duringObjectTopologyReader;

    public async Task<WarehousemanReceiptGate> Load(Guid orderId, Guid objectId, CancellationToken ct)
    {
        var notRequiredBlocker = await LoadNotRequiredBlocker(orderId, objectId, ct);
        if (notRequiredBlocker is not null)
        {
            return new WarehousemanReceiptGate(
                Status: "not_required",
                Blockers: [notRequiredBlocker],
                ForemanRequiredPhotos: new WarehousemanReceiptGateForemanRequiredPhotos(
                    Completed: 0,
                    Total: 0,
                    MissingShotKeys: []),
                K3Approval: new WarehousemanReceiptGateK3Approval(
                    Status: "not_required",
                    ConfirmedAt: null,
                    ApprovedByRole: null));
        }

        var foremanRequiredPhotos = await LoadForemanRequiredPhotos(orderId, objectId, ct);
        // K3 (partner after-decision) is informational only: the gate opens on completed
        // foreman demolition photos alone. Owner decision 2026-06-07 (supersedes ADR-050 K3 gating).
        var k3Approval = await LoadK3Approval(orderId, ct);
        var blockers = new List<string>();

        if (foremanRequiredPhotos.MissingShotKeys.Count > 0)
            blockers.Add("foreman_required_photos");

        return new WarehousemanReceiptGate(
            Status: blockers.Count == 0 ? "ready" : "blocked",
            Blockers: blockers,
            ForemanRequiredPhotos: foremanRequiredPhotos,
            K3Approval: k3Approval);
    }

    private async Task<string?> LoadNotRequiredBlocker(Guid orderId, Guid objectId, CancellationToken ct)
    {
        var topology = await _duringObjectTopologyReader.Read(orderId, ct);
        var items = topology.Objects
            .Where(item => item.WarehouseObjectId == objectId)
            .ToList();

        if (items.Any(item => item.IsMissingOnStore))
            return "object_missing_on_store";

        return items.Any(item => item.Cancellation is not null) ? "object_cancelled" : null;
    }

    private async Task<WarehousemanReceiptGateForemanRequiredPhotos> LoadForemanRequiredPhotos(
        Guid orderId,
        Guid objectId,
        CancellationToken ct)
    {
        var completedShotKeys = (await _foremanDuringMediaReader.LoadActivePhotos(orderId, objectId, ct))
            .Select(item => item.ShotKey)
            .Where(shotKey => !string.IsNullOrWhiteSpace(shotKey))
            .Select(shotKey => shotKey!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var missingShotKeys = RequiredForemanShotKeys
            .Where(shotKey => !completedShotKeys.Contains(shotKey))
            .ToList();

        return new WarehousemanReceiptGateForemanRequiredPhotos(
            Completed: RequiredForemanShotKeys.Length - missingShotKeys.Count,
            Total: RequiredForemanShotKeys.Length,
            MissingShotKeys: missingShotKeys);
    }

    private async Task<WarehousemanReceiptGateK3Approval> LoadK3Approval(Guid orderId, CancellationToken ct)
    {
        var latestSubmit = await _foremanHistoryStore.FindLatestEventPayload(
            orderId,
            [ForemanHistoryEventKind.AfterSubmitted],
            ct);
        var latestDecision = await _foremanHistoryStore.FindLatestEventPayload(
            orderId,
            [ForemanHistoryEventKind.AfterPartnerDecided],
            ct);

        if (latestDecision is not null
            && (latestSubmit is null || latestDecision.OccurredAt >= latestSubmit.OccurredAt))
        {
            var decision = TryReadPayloadString(latestDecision.PayloadJson, "decision");
            if (string.Equals(decision, "approved", StringComparison.OrdinalIgnoreCase))
            {
                return new WarehousemanReceiptGateK3Approval(
                    Status: "confirmed",
                    ConfirmedAt: latestDecision.OccurredAt.ToString("O"),
                    ApprovedByRole: latestDecision.ActorRole);
            }

            if (string.Equals(decision, "rejected", StringComparison.OrdinalIgnoreCase))
            {
                return new WarehousemanReceiptGateK3Approval(
                    Status: "rejected",
                    ConfirmedAt: null,
                    ApprovedByRole: null);
            }
        }

        return latestSubmit is not null
            ? new WarehousemanReceiptGateK3Approval("pending", null, null)
            : new WarehousemanReceiptGateK3Approval("not_submitted", null, null);
    }

    private static string? TryReadPayloadString(string? payloadJson, string propertyName)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (!document.RootElement.TryGetProperty(propertyName, out var property))
                return null;

            return property.ValueKind == JsonValueKind.String ? property.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

}

public sealed record WarehousemanReceiptGate(
    string Status,
    List<string> Blockers,
    WarehousemanReceiptGateForemanRequiredPhotos ForemanRequiredPhotos,
    WarehousemanReceiptGateK3Approval K3Approval);

public sealed record WarehousemanReceiptGateForemanRequiredPhotos(
    int Completed,
    int Total,
    List<string> MissingShotKeys);

public sealed record WarehousemanReceiptGateK3Approval(
    string Status,
    string? ConfirmedAt,
    string? ApprovedByRole);
