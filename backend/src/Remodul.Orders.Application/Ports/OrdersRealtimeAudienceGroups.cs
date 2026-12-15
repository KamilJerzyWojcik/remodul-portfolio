namespace Remodul.Orders.Application.Ports;

public static class OrdersRealtimeAudienceGroups
{
    // Single per-account group (Z4). The connection joins its own acct group server-side in
    // OnConnectedAsync from the authenticated claim, so there is no connect↔subscribe race and
    // the dispatcher fans out to acct:{accountId} for every account in the event audience.
    public static string ForAccount(Guid accountId)
        => $"acct:{accountId:D}";

    public static string ForOrder(Guid orderId)
        => $"order:{orderId:D}";

    public static string ForWorker(Guid workerId)
        => $"worker:{workerId:D}";

    public static string ForSubcontractor(Guid subcontractorId)
        => $"subcontractor:{subcontractorId:D}";

    public static string ForPartner(Guid partnerAccountId)
        => $"partner:{partnerAccountId:D}";

    public static string ForWarehouseman(Guid warehousemanAccountId)
        => $"warehouseman:{warehousemanAccountId:D}";

    public static string ForCoordinatorTenant(Guid contractorAccountId)
        => $"coordinator:{contractorAccountId:D}";
}
