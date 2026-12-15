using System.Text.Json;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed partial class ForemanDuringUseCases
{
    // Ownership is durable: a warehouse object originally declared by the specialist/coordinator
    // must keep its CreatedByRole across foreman edits. Toggling client-warehouse off removes the
    // warehouse row, so the original role is recovered from the foreman history payload. Only a
    // genuinely new (foreman-created) object falls through to "foreman".
    private async Task<string> ResolveCreatedByRole(
        Guid orderId,
        Guid contractorAccountId,
        Guid? warehouseObjectId,
        string objectId,
        CancellationToken ct)
    {
        if (warehouseObjectId.HasValue)
        {
            var entityRole = await objectWritePort.ReadCreatedByRole(orderId, contractorAccountId, warehouseObjectId.Value, ct);
            if (!string.IsNullOrWhiteSpace(entityRole))
                return entityRole;
        }

        var historyRole = await FindLastRecordedCreatedByRole(orderId, objectId, ct);
        if (!string.IsNullOrWhiteSpace(historyRole))
            return historyRole;

        return "foreman";
    }

    private async Task<string?> FindLastRecordedCreatedByRole(Guid orderId, string objectId, CancellationToken ct)
    {
        var payloads = await historyStore.FindPayloadsByObjectId(
            orderId,
            ForemanHistoryEventKind.DuringObjectUpserted,
            objectId,
            ct);

        return payloads
            .OrderByDescending(entry => entry.OccurredAt)
            .Select(entry => ReadCreatedByRoleFromPayload(entry.PayloadJson))
            .FirstOrDefault(role => !string.IsNullOrWhiteSpace(role));
    }

    private static string? ReadCreatedByRoleFromPayload(string? payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(payloadJson);
            if (document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("createdByRole", out var property)
                && property.ValueKind == JsonValueKind.String)
            {
                var value = property.GetString();
                return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
            }
        }
        catch (JsonException)
        {
        }

        return null;
    }
}
