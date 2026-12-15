internal static class OrdersClientWarehouseObjectRules
{
    internal const string Tag = "Magazyn klienta";
    internal const string Status = "Do wysyłki (magazyn klienta)";
    internal const string DisposalTag = "Utylizacja";
    internal const string DisposalStatus = "Do utylizacji";

    internal static string TagFor(bool transportToWarehouse)
        => transportToWarehouse ? Tag : DisposalTag;

    internal static string StatusFor(bool transportToWarehouse)
        => transportToWarehouse ? Status : DisposalStatus;
}
