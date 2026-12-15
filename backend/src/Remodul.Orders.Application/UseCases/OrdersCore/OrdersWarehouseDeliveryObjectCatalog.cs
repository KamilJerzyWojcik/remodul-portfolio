namespace Remodul.Orders.Application.UseCases.OrdersCore;

public sealed record OrderWarehouseDeliveryObjectCatalogItem(string Name, int DefaultQuantity);

public sealed record OrderWarehouseRequestedObjectInput(string Name, int? Quantity, bool? TransportToWarehouse);

public sealed record OrderWarehouseRequestedObject(string Name, int Quantity, bool TransportToWarehouse);

public sealed record OrderWarehouseObjectsValidationError(string Field, string Message);

public sealed record OrderWarehouseRequestedObjectsNormalizationResult(
    IReadOnlyList<OrderWarehouseRequestedObject> Items,
    IReadOnlyList<OrderWarehouseObjectsValidationError> Errors);

public sealed record OrderWarehouseDeliveryObjectsNormalizationResult(
    IReadOnlyList<OrderWarehouseDeliveryObjectInput> Items,
    IReadOnlyList<OrderDisposalObject> DisposalItems,
    IReadOnlyList<OrderWarehouseObjectsValidationError> Errors);

public static class OrdersWarehouseDeliveryObjectCatalog
{
    public const int DefaultQuantity = 1;
    public const int MaxQuantityPerItem = 50;
    public const int MaxGeneratedObjectsPerOrder = 100;
    public const int MaxObjectNameLength = 500;

    private static readonly string[] Names =
    [
        "Klimatyzacja",
        "Lodówka na alkohol",
        "Szafka na papierosy",
        "Agregat chłodniczy",
        "Roller grill",
        "Wizualizacja wewnętrzna",
        "Zamrażarka Aro",
        "Kontakt grill",
        "Wizualizacja zewnętrzna",
        "Piec",
        "Szafa mroźnicza 1D",
        "Instalacja chłodnicza",
        "Piec MCH",
        "Szafa mroźnicza 2D",
        "Mikrofalówka",
        "Regał chłodniczy z drzwiami",
        "Kawomat",
        "Regał chłodniczy bez drzwi",
        "Lodówka podblatowa",
        "Regały suche",
        "Chłodziarko - Zamrażarka",
        "Regał na pieczywo",
        "Boks kasowy",
        "Zamrażarka skrzyniowa",
    ];

    public static IReadOnlyList<OrderWarehouseDeliveryObjectCatalogItem> Items { get; } =
        Names.Select(name => new OrderWarehouseDeliveryObjectCatalogItem(name, DefaultQuantity)).ToArray();
}

public static class OrderWarehouseDeliveryObjectQuantityNormalizer
{
    public static OrderWarehouseRequestedObjectsNormalizationResult NormalizeRequestedObjects(
        IEnumerable<OrderWarehouseRequestedObjectInput>? items)
    {
        var errors = new List<OrderWarehouseObjectsValidationError>();
        var merged = new List<MergedRequestedObject>();

        foreach (var indexed in (items ?? []).Select((item, index) => new { item, index }))
        {
            var name = NormalizeName(indexed.item.Name);
            if (string.IsNullOrWhiteSpace(name))
                continue;

            AddNameLengthError(errors, $"warehouseRequestedObjects.{indexed.index}.name", name);
            var quantity = indexed.item.Quantity ?? OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity;
            AddQuantityError(errors, $"warehouseRequestedObjects.{indexed.index}.quantity", quantity);
            var transportToWarehouse = indexed.item.TransportToWarehouse ?? true;

            var existing = merged.FirstOrDefault(item => IsSameName(item.Name, name));
            if (existing is null)
            {
                merged.Add(new MergedRequestedObject(name, quantity, transportToWarehouse));
            }
            else
            {
                existing.Quantity += quantity;
            }
        }

        AddTotalError(errors, merged.Sum(item => item.Quantity), "warehouseRequestedObjects");

        if (errors.Count > 0)
            return new OrderWarehouseRequestedObjectsNormalizationResult([], errors);

        return new OrderWarehouseRequestedObjectsNormalizationResult(
            merged.Select(item => new OrderWarehouseRequestedObject(item.Name, item.Quantity, item.TransportToWarehouse)).ToList(),
            []);
    }

    public static OrderWarehouseDeliveryObjectsNormalizationResult NormalizeDeliveryObjects(
        IEnumerable<OrderWarehouseDeliveryObjectInput>? items)
    {
        var errors = new List<OrderWarehouseObjectsValidationError>();
        var existingObjects = new List<OrderWarehouseDeliveryObjectInput>();
        var newObjects = new List<MergedRequestedObject>();
        var disposalMerged = new List<MergedRequestedObject>();
        var existingDisposalItems = new List<OrderDisposalObject>();

        foreach (var indexed in (items ?? []).Select((item, index) => new { item, index }))
        {
            var name = NormalizeName(indexed.item.Name);
            if (string.IsNullOrWhiteSpace(name))
                continue;

            AddNameLengthError(errors, $"objects.{indexed.index}.name", name);
            var quantity = indexed.item.Quantity ?? OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity;
            AddQuantityError(errors, $"objects.{indexed.index}.quantity", quantity);
            var transportToWarehouse = indexed.item.TransportToWarehouse ?? true;

            if (indexed.item.ObjectId.HasValue)
            {
                if (quantity != OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity)
                    errors.Add(new OrderWarehouseObjectsValidationError(
                        $"objects.{indexed.index}.quantity",
                        "Existing object quantity must be 1."));

                existingObjects.Add(new OrderWarehouseDeliveryObjectInput(
                    indexed.item.ObjectId,
                    name,
                    OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity,
                    transportToWarehouse));
                if (!transportToWarehouse)
                    existingDisposalItems.Add(new OrderDisposalObject(name, OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity));
                continue;
            }

            var target = transportToWarehouse ? newObjects : disposalMerged;
            var existing = target.FirstOrDefault(item => IsSameName(item.Name, name));
            if (existing is null)
            {
                target.Add(new MergedRequestedObject(name, quantity, transportToWarehouse));
            }
            else
            {
                existing.Quantity += quantity;
            }
        }

        var disposalItems = existingDisposalItems
            .Concat(disposalMerged.Select(item => new OrderDisposalObject(item.Name, item.Quantity)))
            .ToList();
        var expandedNewObjects = ExpandNewObjects(newObjects, errors);
        AddTotalError(errors, existingObjects.Count + expandedNewObjects.Count + disposalItems.Sum(item => item.Quantity), "objects");

        if (errors.Count > 0)
            return new OrderWarehouseDeliveryObjectsNormalizationResult([], [], errors);

        return new OrderWarehouseDeliveryObjectsNormalizationResult(
            existingObjects
                .Concat(expandedNewObjects)
                .ToList(),
            disposalItems,
            []);
    }

    private static List<OrderWarehouseDeliveryObjectInput> ExpandNewObjects(
        IReadOnlyList<MergedRequestedObject> items,
        List<OrderWarehouseObjectsValidationError> errors)
    {
        var expanded = new List<OrderWarehouseDeliveryObjectInput>();
        foreach (var item in items)
        {
            if (item.Quantity == OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity)
            {
                AddNameLengthError(errors, "objects.name", item.Name);
                expanded.Add(new OrderWarehouseDeliveryObjectInput(
                    null,
                    item.Name,
                    OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity,
                    item.TransportToWarehouse));
                continue;
            }

            for (var index = 1; index <= item.Quantity; index++)
            {
                var generatedName = $"{item.Name} {index}/{item.Quantity}";
                AddNameLengthError(errors, "objects.name", generatedName);
                expanded.Add(new OrderWarehouseDeliveryObjectInput(
                    null,
                    generatedName,
                    OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity,
                    item.TransportToWarehouse));
            }
        }

        return expanded;
    }

    private static void AddQuantityError(List<OrderWarehouseObjectsValidationError> errors, string field, int quantity)
    {
        if (quantity < OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity
            || quantity > OrdersWarehouseDeliveryObjectCatalog.MaxQuantityPerItem)
        {
            errors.Add(new OrderWarehouseObjectsValidationError(
                field,
                $"Quantity must be between {OrdersWarehouseDeliveryObjectCatalog.DefaultQuantity} and {OrdersWarehouseDeliveryObjectCatalog.MaxQuantityPerItem}."));
        }
    }

    private static void AddTotalError(List<OrderWarehouseObjectsValidationError> errors, int total, string field)
    {
        if (total > OrdersWarehouseDeliveryObjectCatalog.MaxGeneratedObjectsPerOrder)
        {
            errors.Add(new OrderWarehouseObjectsValidationError(
                field,
                $"Maximum generated objects per order is {OrdersWarehouseDeliveryObjectCatalog.MaxGeneratedObjectsPerOrder}."));
        }
    }

    private static void AddNameLengthError(List<OrderWarehouseObjectsValidationError> errors, string field, string name)
    {
        if (name.Length > OrdersWarehouseDeliveryObjectCatalog.MaxObjectNameLength)
        {
            errors.Add(new OrderWarehouseObjectsValidationError(
                field,
                $"Maximum length is {OrdersWarehouseDeliveryObjectCatalog.MaxObjectNameLength}."));
        }
    }

    private static string NormalizeName(string? name)
        => string.IsNullOrWhiteSpace(name)
            ? string.Empty
            : string.Join(" ", name.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static bool IsSameName(string left, string right)
        => string.Equals(left, right, StringComparison.OrdinalIgnoreCase);

    private sealed class MergedRequestedObject(string name, int quantity, bool transportToWarehouse = true)
    {
        public string Name { get; } = name;
        public int Quantity { get; set; } = quantity;
        public bool TransportToWarehouse { get; } = transportToWarehouse;
    }
}
