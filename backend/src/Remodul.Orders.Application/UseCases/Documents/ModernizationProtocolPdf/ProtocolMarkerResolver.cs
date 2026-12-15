namespace Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;

// Pure resolver mapping the OrdersWarehouseDeliveryObjectCatalog plus
// custom protocol input objects to per-row protocol markers based on order state.
//
// Decision matrix (per Kamil's 2026-05-25 doprecyzowanie):
// - Object not in protocol input list                          -> [Z] (no qty)
//   "Zostaje na sklepie u klienta" - the default for any catalog
//   entry that nobody added to this order.
// - Object IS in protocol input + isMissingOnStore=true         -> [X] (no qty)
//   Foreman's K2 toggle "Obiektu nie ma na sklepie".
// - Object IS in protocol input + transportToWarehouse=true     -> [t] + qty
//   "Wywoz na magazyn klienta". Quantity is the count of entries
//   in the protocol input with the same name.
// - Object IS in protocol input + transportToWarehouse=false    -> [V] (+ qty when repeated)
//   "Zabrano" - handled on-site without client warehouse transport.
public static class ProtocolMarkerResolver
{
    public static IReadOnlyList<ModernizationProtocolPdfCatalogItem> Resolve(
        IReadOnlyList<string> catalogNames,
        IReadOnlyList<ProtocolDeliveryObjectInput> deliveryObjects)
    {
        ArgumentNullException.ThrowIfNull(catalogNames);
        ArgumentNullException.ThrowIfNull(deliveryObjects);

        var groups = deliveryObjects
            .Select((item, index) => new DeliveryObjectGroupEntry(item, NormalizeName(item.Name), index))
            .GroupBy(entry => entry.NormalizedName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(
                group => group.Key,
                group => new DeliveryObjectGroup(
                    DisplayName: group.First().NormalizedName,
                    FirstIndex: group.Min(entry => entry.Index),
                    Items: group.Select(entry => entry.Item).ToList()),
                StringComparer.OrdinalIgnoreCase);

        var rows = new List<ModernizationProtocolPdfCatalogItem>(catalogNames.Count);
        var catalogKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var name in catalogNames)
        {
            var normalized = NormalizeName(name);
            catalogKeys.Add(normalized);
            if (!groups.TryGetValue(normalized, out var matched) || matched.Count == 0)
            {
                rows.Add(new ModernizationProtocolPdfCatalogItem(
                    Name: name,
                    Marker: ModernizationProtocolMarker.Stays,
                    Quantity: null));
                continue;
            }

            rows.Add(ResolveRow(name, matched.Items));
        }

        foreach (var customGroup in groups.Values
                     .Where(group => !catalogKeys.Contains(group.DisplayName))
                     .OrderBy(group => group.FirstIndex))
        {
            if (string.IsNullOrWhiteSpace(customGroup.DisplayName))
                continue;

            rows.Add(ResolveRow(customGroup.DisplayName, customGroup.Items));
        }

        return rows;
    }

    private static ModernizationProtocolPdfCatalogItem ResolveRow(
        string name,
        IReadOnlyCollection<ProtocolDeliveryObjectInput> matched)
    {
        if (matched.Any(item => item.IsCancelled))
        {
            return new ModernizationProtocolPdfCatalogItem(
                Name: name,
                Marker: ModernizationProtocolMarker.NotPerformed,
                Quantity: null);
        }

        if (matched.Any(item => item.IsMissingOnStore))
        {
            return new ModernizationProtocolPdfCatalogItem(
                Name: name,
                Marker: ModernizationProtocolMarker.NotOnSite,
                Quantity: null);
        }

        var transportCount = matched.Count(item => item.TransportToWarehouse);
        if (transportCount > 0)
        {
            return new ModernizationProtocolPdfCatalogItem(
                Name: name,
                Marker: ModernizationProtocolMarker.TransportToWarehouse,
                Quantity: transportCount);
        }

        return new ModernizationProtocolPdfCatalogItem(
            Name: name,
            Marker: ModernizationProtocolMarker.PerformedOnSite,
            Quantity: matched.Count > 1 ? matched.Count : null);
    }

    private static string NormalizeName(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return string.Empty;

        var collapsed = string.Join(
            ' ',
            value.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return StripQuantitySuffix(collapsed);
    }

    private static string StripQuantitySuffix(string value)
    {
        var lastSpaceIndex = value.LastIndexOf(' ');
        if (lastSpaceIndex < 0 || lastSpaceIndex == value.Length - 1)
            return value;

        var suffix = value[(lastSpaceIndex + 1)..];
        var slashIndex = suffix.IndexOf('/');
        if (slashIndex <= 0 || slashIndex == suffix.Length - 1)
            return value;

        return int.TryParse(suffix[..slashIndex], out _)
               && int.TryParse(suffix[(slashIndex + 1)..], out _)
            ? value[..lastSpaceIndex].TrimEnd()
            : value;
    }

    private sealed record DeliveryObjectGroupEntry(
        ProtocolDeliveryObjectInput Item,
        string NormalizedName,
        int Index);

    private sealed record DeliveryObjectGroup(
        string DisplayName,
        int FirstIndex,
        IReadOnlyList<ProtocolDeliveryObjectInput> Items)
    {
        public int Count => Items.Count;
    }
}

// One row of warehouse delivery object state for the resolver. The
// resolver doesn't reach into EF; the caller (source builder) projects
// from the entity + foreman snapshot.
public sealed record ProtocolDeliveryObjectInput(
    string Name,
    bool TransportToWarehouse,
    bool IsMissingOnStore,
    bool IsCancelled);
