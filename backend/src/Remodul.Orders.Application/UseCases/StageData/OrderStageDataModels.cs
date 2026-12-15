namespace Remodul.Orders.Application.UseCases.StageData;

public enum OrderStageDataHistoryEventKind
{
    TechnicalDataUpdated = 1,
    CoordinatorDataCollectionUpdated = 2,
    SettlementSummaryUpdated = 3,
    InvoiceStageUpdated = 4,
}

public static class OrderStageDataHistoryEventKindMapper
{
    public static string ToWire(OrderStageDataHistoryEventKind kind)
        => kind switch
        {
            OrderStageDataHistoryEventKind.TechnicalDataUpdated => "TechnicalDataUpdated",
            OrderStageDataHistoryEventKind.CoordinatorDataCollectionUpdated => "CoordinatorDataCollectionUpdated",
            OrderStageDataHistoryEventKind.SettlementSummaryUpdated => "SettlementSummaryUpdated",
            OrderStageDataHistoryEventKind.InvoiceStageUpdated => "InvoiceStageUpdated",
            _ => string.Empty,
        };
}

public sealed record OrderStageDataOrder(
    Guid OrderId,
    Guid ClientAccountId,
    Guid ContractorAccountId,
    Guid PartnerId,
    string BusinessStatus);

public sealed record OrderStageDataHistoryEntry(
    Guid Id,
    DateTimeOffset OccurredAt,
    string? PayloadJson);

public sealed record OrderStageDataWarehousemanCandidate(
    Guid AccountId,
    string FirstName,
    string LastName)
{
    public string DisplayName => $"{FirstName} {LastName}".Trim();
}

public sealed record OrderStageDataSubcontractorAssignment(Guid SubcontractorId);

public sealed record OrderStageDataWorkerCandidate(
    Guid Id,
    string FirstName,
    string LastName)
{
    public string DisplayName => $"{FirstName} {LastName}".Trim();
}

public enum OrderStageDataNotificationKind
{
    WarehousemanTaskAssigned = 1,
    ForemanNewOrder = 2,
}

public sealed record OrderStageDataNotificationIntent(
    OrderStageDataNotificationKind Kind,
    Guid OrderId,
    Guid? TargetAccountId,
    Guid HistoryId,
    string EventKind,
    string Title,
    string Url);
