using System.Globalization;
using System.Text.Json.Nodes;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

internal static class PlanningCalendarPayloadReader
{
    public static string ResolveLatestCoordinatorEstimatedAmount(IReadOnlyList<OrderV2HistoryEntryEntity>? coordinatorEntries)
    {
        if (coordinatorEntries is null || coordinatorEntries.Count == 0)
            return string.Empty;

        foreach (var entry in coordinatorEntries)
        {
            var payload = ParsePayload(entry.PayloadJson);
            var estimatedAmount = ReadPayloadString(payload, "estimatedAmount");
            if (!string.IsNullOrWhiteSpace(estimatedAmount))
                return estimatedAmount;
        }

        return string.Empty;
    }

    public static bool HasOwnCrewReady(IReadOnlyList<OrderV2HistoryEntryEntity>? coordinatorEntries)
    {
        if (coordinatorEntries is null || coordinatorEntries.Count == 0)
            return false;

        foreach (var entry in coordinatorEntries)
        {
            var payload = ParsePayload(entry.PayloadJson);
            if (OrdersV2PayloadRules.HasCompleteCoordinatorData(payload, hasDelegation: false))
                return true;
        }

        return false;
    }

    public static string ReadPayloadString(JsonObject? payload, string key)
        => OrdersV2PayloadRules.ReadPayloadString(payload, key);

    public static Guid? ReadPayloadGuid(JsonObject? payload, string key)
        => OrdersV2PayloadRules.ReadPayloadGuid(payload, key);

    public static List<Guid> ReadPayloadGuidList(JsonObject? payload, string key)
        => OrdersV2PayloadRules.ReadPayloadGuidList(payload, key);

    public static string ResolveForemanLabel(
        Guid? foremanWorkerId,
        JsonObject? latestCoordinatorPayload,
        JsonObject? completionPayload,
        IReadOnlyDictionary<Guid, string> workerNamesById)
    {
        if (foremanWorkerId.HasValue && workerNamesById.TryGetValue(foremanWorkerId.Value, out var workerName))
            return workerName;

        var completionForemanName = ReadPayloadString(completionPayload, "foremanName");
        if (!string.IsNullOrWhiteSpace(completionForemanName))
            return completionForemanName;

        var coordinatorForemanName = ReadPayloadString(latestCoordinatorPayload, "foreman");
        return coordinatorForemanName;
    }

    public static JsonObject? ParsePayload(string? payloadJson)
        => OrdersV2PayloadRules.ParsePayload(payloadJson);

    public static bool TryParseDate(string value, out DateOnly date)
        => DateOnly.TryParseExact(value, "yyyy-MM-dd", null, DateTimeStyles.None, out date);

    public static decimal? TryParseKg(string? value)
        => decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed)
            ? parsed
            : null;

    public static string FormatKg(decimal value)
        => value.ToString("0.###", CultureInfo.InvariantCulture);
}
