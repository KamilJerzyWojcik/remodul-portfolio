namespace Remodul.Orders.Domain.Workflow;

public enum OrdersHistoryEventType
{
    OrderCreated = 1,
    OrderEnteredExceptionMode = 2,
    OrderSubmitted = 3,
    TechnicalDataUpdated = 4,
    CoordinatorDataCollectionUpdated = 5,
    SettlementSummaryUpdated = 6,
    InvoiceStageUpdated = 7,
    ExecutionStarted = 8,
    ExecutionMarkedDone = 9,
    InvoiceMarkedIssued = 10,
    OrderClosed = 11,
    OrderCancelled = 12,
    Penalty72hApplied = 13,
    ExceptionApprovedByCoordinator = 14,
    ExceptionRejectedByCoordinator = 15,
    SubcontractorAssigned = 16,
    SubcontractorAssignmentRevoked = 17,
    CrewCompletedBySubcontractor = 18,
    WorkDocumentationUploaded = 19,
    ForemanBeforeSubmitted = 21,
    WorkDocumentationSealed = 22,
}

public static class OrdersHistoryEventTypeMapper
{
    public static bool TryParse(string? value, out OrdersHistoryEventType eventType)
    {
        eventType = value switch
        {
            "OrderCreated" => OrdersHistoryEventType.OrderCreated,
            "OrderEnteredExceptionMode" => OrdersHistoryEventType.OrderEnteredExceptionMode,
            "OrderSubmitted" => OrdersHistoryEventType.OrderSubmitted,
            "TechnicalDataUpdated" => OrdersHistoryEventType.TechnicalDataUpdated,
            "CoordinatorDataCollectionUpdated" => OrdersHistoryEventType.CoordinatorDataCollectionUpdated,
            "SettlementSummaryUpdated" => OrdersHistoryEventType.SettlementSummaryUpdated,
            "InvoiceStageUpdated" => OrdersHistoryEventType.InvoiceStageUpdated,
            "ExecutionStarted" => OrdersHistoryEventType.ExecutionStarted,
            "ExecutionMarkedDone" => OrdersHistoryEventType.ExecutionMarkedDone,
            "InvoiceMarkedIssued" => OrdersHistoryEventType.InvoiceMarkedIssued,
            "OrderClosed" => OrdersHistoryEventType.OrderClosed,
            "OrderCancelled" => OrdersHistoryEventType.OrderCancelled,
            "Penalty72hApplied" => OrdersHistoryEventType.Penalty72hApplied,
            "ExceptionApprovedByCoordinator" => OrdersHistoryEventType.ExceptionApprovedByCoordinator,
            "ExceptionRejectedByCoordinator" => OrdersHistoryEventType.ExceptionRejectedByCoordinator,
            "SubcontractorAssigned" => OrdersHistoryEventType.SubcontractorAssigned,
            "SubcontractorAssignmentRevoked" => OrdersHistoryEventType.SubcontractorAssignmentRevoked,
            "CrewCompletedBySubcontractor" => OrdersHistoryEventType.CrewCompletedBySubcontractor,
            "WorkDocumentationUploaded" => OrdersHistoryEventType.WorkDocumentationUploaded,
            "ForemanBeforeSubmitted" => OrdersHistoryEventType.ForemanBeforeSubmitted,
            "WorkDocumentationSealed" => OrdersHistoryEventType.WorkDocumentationSealed,
            _ => default,
        };

        return value is "OrderCreated"
            or "OrderEnteredExceptionMode"
            or "OrderSubmitted"
            or "TechnicalDataUpdated"
            or "CoordinatorDataCollectionUpdated"
            or "SettlementSummaryUpdated"
            or "InvoiceStageUpdated"
            or "ExecutionStarted"
            or "ExecutionMarkedDone"
            or "InvoiceMarkedIssued"
            or "OrderClosed"
            or "OrderCancelled"
            or "Penalty72hApplied"
            or "ExceptionApprovedByCoordinator"
            or "ExceptionRejectedByCoordinator"
            or "SubcontractorAssigned"
            or "SubcontractorAssignmentRevoked"
            or "CrewCompletedBySubcontractor"
            or "WorkDocumentationUploaded"
            or "ForemanBeforeSubmitted"
            or "WorkDocumentationSealed";
    }

    public static string ToWire(OrdersHistoryEventType eventType)
        => eventType switch
        {
            OrdersHistoryEventType.OrderCreated => "OrderCreated",
            OrdersHistoryEventType.OrderEnteredExceptionMode => "OrderEnteredExceptionMode",
            OrdersHistoryEventType.OrderSubmitted => "OrderSubmitted",
            OrdersHistoryEventType.TechnicalDataUpdated => "TechnicalDataUpdated",
            OrdersHistoryEventType.CoordinatorDataCollectionUpdated => "CoordinatorDataCollectionUpdated",
            OrdersHistoryEventType.SettlementSummaryUpdated => "SettlementSummaryUpdated",
            OrdersHistoryEventType.InvoiceStageUpdated => "InvoiceStageUpdated",
            OrdersHistoryEventType.ExecutionStarted => "ExecutionStarted",
            OrdersHistoryEventType.ExecutionMarkedDone => "ExecutionMarkedDone",
            OrdersHistoryEventType.InvoiceMarkedIssued => "InvoiceMarkedIssued",
            OrdersHistoryEventType.OrderClosed => "OrderClosed",
            OrdersHistoryEventType.OrderCancelled => "OrderCancelled",
            OrdersHistoryEventType.Penalty72hApplied => "Penalty72hApplied",
            OrdersHistoryEventType.ExceptionApprovedByCoordinator => "ExceptionApprovedByCoordinator",
            OrdersHistoryEventType.ExceptionRejectedByCoordinator => "ExceptionRejectedByCoordinator",
            OrdersHistoryEventType.SubcontractorAssigned => "SubcontractorAssigned",
            OrdersHistoryEventType.SubcontractorAssignmentRevoked => "SubcontractorAssignmentRevoked",
            OrdersHistoryEventType.CrewCompletedBySubcontractor => "CrewCompletedBySubcontractor",
            OrdersHistoryEventType.WorkDocumentationUploaded => "WorkDocumentationUploaded",
            OrdersHistoryEventType.ForemanBeforeSubmitted => "ForemanBeforeSubmitted",
            OrdersHistoryEventType.WorkDocumentationSealed => "WorkDocumentationSealed",
            _ => string.Empty,
        };
}
