using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

// Builds a ModernizationProtocolPdfDocument from order state.
//
// Source materials:
// - OrderV2OrderEntity                            -> orderNumber, location, executionDate
// - IAM accounts                                  -> contractor company name
// - "TechnicalDataUpdated" payload                -> activityDescription (Likwidacja / Remodeling)
// - OrderV2WarehouseDeliveryObject + foreman topology -> per-object marker resolution
// - Foreman history AdditionalNoteAdded           -> "Informacje dodatkowe" lines
// - Foreman topology IsMissingOnStore             -> "Informacje dodatkowe" lines
// - Foreman topology Cancellation (reason)        -> "Informacje dodatkowe" lines
//
// Per task 14: the "Informacje dodatkowe" section is built EXCLUSIVELY
// from foreman-authored data. The specialist's stage-2 additionalInformation
// is intentionally NOT used here.
public sealed class OrdersModernizationProtocolPdfSourceBuilder(
    DbContext db,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IIamContractorBrandingReadPort iamContractorBrandingReadPort,
    OrderStateHistoryEntryReader historyEntryReader,
    DuringObjectTopologyReader topologyReader,
    IOrderForemanHistoryStore foremanHistoryStore)
{
    private const string FallbackContractorCompanyName = "Wykonawca";

    private static readonly TimeZoneInfo WarsawTimeZone = ResolveWarsawTimeZone();

    private readonly DbContext _db = db;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IIamContractorBrandingReadPort _iamContractorBrandingReadPort = iamContractorBrandingReadPort;
    private readonly OrderStateHistoryEntryReader _historyEntryReader = historyEntryReader;
    private readonly DuringObjectTopologyReader _topologyReader = topologyReader;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;

    public async Task<ModernizationProtocolPdfDocument> Build(
        OrderV2OrderEntity order,
        DateTimeOffset generatedAtUtc,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(order);

        var contractorCompanyName = await ResolveContractorCompanyName(order.ContractorAccountId, ct);
        var contractorBranding = await _iamContractorBrandingReadPort.GetByAccountId(order.ContractorAccountId, ct);

        var technicalEntry = await _historyEntryReader.GetLatest(order.Id, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
        var activityDescription = OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "activityDescription");

        var deliveryObjects = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .Where(item => item.OrderId == order.Id)
            .OrderBy(item => item.Sequence)
            .ToListAsync(ct);

        var topology = await _topologyReader.Read(order.Id, ct);
        var resolverInputs = BuildProtocolDeliveryObjectInputs(deliveryObjects, topology);

        var catalogNames = OrdersWarehouseDeliveryObjectCatalog.Items
            .Select(item => item.Name)
            .ToList();
        var catalogItems = ProtocolMarkerResolver.Resolve(catalogNames, resolverInputs);

        var additionalInformation = await BuildForemanAdditionalInformation(order.Id, topology, ct);

        var metadata = new ModernizationProtocolPdfMetadata(
            OrderNumber: order.OrderNumber,
            ContractorCompanyName: contractorCompanyName,
            Location: order.Location ?? string.Empty,
            ExecutionDateLabel: order.ExecutionDate.ToString("dd.MM.yyyy"),
            GeneratedAtUtc: generatedAtUtc);

        var branding = new ModernizationProtocolPdfBranding(
            CompanyName: contractorCompanyName,
            LogoDataUrl: contractorBranding?.LogoDataUrl);

        return new ModernizationProtocolPdfDocument(
            Metadata: metadata,
            Branding: branding,
            ActivityDescription: activityDescription,
            CatalogItems: catalogItems,
            AdditionalInformation: additionalInformation);
    }

    private static IReadOnlyList<ProtocolDeliveryObjectInput> BuildProtocolDeliveryObjectInputs(
        IReadOnlyList<OrderV2WarehouseDeliveryObjectEntity> deliveryObjects,
        DuringObjectTopologySnapshot topology)
    {
        // DuringObjectTopologyReader projects the foreman mutation log
        // into per-object state. Existing warehouse delivery rows remain
        // the source for client-warehouse objects; foreman-only K2 objects
        // are appended as protocol inputs without writing them to warehouse.
        var topologyByObjectId = topology.Objects
            .Where(item => item.WarehouseObjectId.HasValue)
            .ToDictionary(item => item.WarehouseObjectId!.Value);

        var deliveryInputs = deliveryObjects
            .Select(item =>
            {
                var matched = topologyByObjectId.TryGetValue(item.Id, out var topo) ? topo : null;
                return new ProtocolDeliveryObjectInput(
                    Name: item.Name,
                    TransportToWarehouse: matched?.IsClientWarehouse ?? item.TransportToWarehouse,
                    IsMissingOnStore: matched?.IsMissingOnStore ?? false,
                    IsCancelled: matched?.Cancellation is not null);
            });

        var foremanOnlyInputs = topology.Objects
            .Where(item => !item.WarehouseObjectId.HasValue)
            .Where(item => !string.IsNullOrWhiteSpace(item.Name))
            .Select(item => new ProtocolDeliveryObjectInput(
                Name: item.Name,
                TransportToWarehouse: item.IsClientWarehouse,
                IsMissingOnStore: item.IsMissingOnStore,
                IsCancelled: item.Cancellation is not null));

        return deliveryInputs
            .Concat(foremanOnlyInputs)
            .ToList();
    }

    private async Task<string> BuildForemanAdditionalInformation(
        Guid orderId,
        DuringObjectTopologySnapshot topology,
        CancellationToken ct)
    {
        var noteEntries = await _foremanHistoryStore.FindEventPayloads(
            orderId,
            [ForemanHistoryEventKind.AdditionalNoteAdded],
            ct);

        var noteLines = noteEntries
            .Select(entry => TryReadNoteBody(entry) is { } body
                ? new ForemanInfoLine(entry.OccurredAt, FormatLine(entry.OccurredAt, body))
                : null)
            .Where(line => line is not null)
            .Select(line => line!)
            .OrderBy(line => line.OccurredAt)
            .ToList();

        var missingLines = topology.Objects
            .Where(item => item.IsMissingOnStore)
            .OrderBy(item => item.CreatedAt)
            .Select(item => new ForemanInfoLine(
                item.CreatedAt,
                FormatLine(item.CreatedAt, $"obiekt '{item.Name}' — nie ma na sklepie")))
            .ToList();

        var cancelledLines = topology.Objects
            .Where(item => item.Cancellation is not null)
            .OrderBy(item => item.Cancellation!.CancelledAt)
            .Select(item =>
            {
                var cancellation = item.Cancellation!;
                var collapsedReason = CollapseWhitespace(cancellation.Reason);
                return new ForemanInfoLine(
                    cancellation.CancelledAt,
                    FormatLine(cancellation.CancelledAt, $"obiekt '{item.Name}' — nie wykonano: {collapsedReason}"));
            })
            .ToList();

        var allLines = noteLines
            .Concat(missingLines)
            .Concat(cancelledLines)
            .Select(line => line.Text);

        return string.Join("\n", allLines);
    }

    private static string? TryReadNoteBody(ForemanHistoryEventPayloadEntry entry)
    {
        if (string.IsNullOrWhiteSpace(entry.PayloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(entry.PayloadJson);
            var root = document.RootElement;
            if (!root.TryGetProperty("body", out var bodyElement) || bodyElement.ValueKind != JsonValueKind.String)
                return null;

            var body = bodyElement.GetString();
            return string.IsNullOrWhiteSpace(body) ? null : CollapseWhitespace(body);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string FormatLine(DateTimeOffset occurredAt, string body)
    {
        var localTime = TimeZoneInfo.ConvertTime(occurredAt, WarsawTimeZone);
        var timeLabel = localTime.ToString("dd.MM HH:mm", CultureInfo.InvariantCulture);
        return $"[{timeLabel}]: {body}";
    }

    private static string CollapseWhitespace(string value)
    {
        var trimmed = value.Trim();
        return trimmed
            .Replace("\r\n", " ", StringComparison.Ordinal)
            .Replace('\r', ' ')
            .Replace('\n', ' ');
    }

    private static TimeZoneInfo ResolveWarsawTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Europe/Warsaw");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Central European Standard Time");
        }
    }

    private async Task<string> ResolveContractorCompanyName(Guid contractorAccountId, CancellationToken ct)
    {
        var accounts = await _iamOrdersAccountManagementPort.GetByIds([contractorAccountId], ct);
        if (accounts.TryGetValue(contractorAccountId, out var account) && !string.IsNullOrWhiteSpace(account.CompanyName))
            return account.CompanyName;

        return FallbackContractorCompanyName;
    }

    private sealed record ForemanInfoLine(DateTimeOffset OccurredAt, string Text);
}
