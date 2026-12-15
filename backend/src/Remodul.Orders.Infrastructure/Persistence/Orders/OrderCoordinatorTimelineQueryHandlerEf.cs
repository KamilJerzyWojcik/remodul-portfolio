using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.Documents.ModernizationProtocolPdf;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderCoordinatorTimelineQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    OrderStateProjectionBuilder projectionBuilder,
    IOrderForemanHistoryStore foremanHistoryStore,
    OrderCroGasCompletionStateReader croGasCompletionStateReader,
    WarehousemanTaskStateReader warehousemanTaskStateReader,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private static readonly string[] StepIds =
    [
        "waitingForSpecialistData",
        "exceptionDecision",
        "warehouseObjects",
        "estimate",
        "crewAssignment",
        "executionHandoff",
        "workDocumentationReview",
        "invoice",
        "paymentClose",
        "completed",
    ];

    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderStateProjectionBuilder _projectionBuilder = projectionBuilder;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private readonly OrderCroGasCompletionStateReader _croGasCompletionStateReader = croGasCompletionStateReader;
    private readonly WarehousemanTaskStateReader _warehousemanTaskStateReader = warehousemanTaskStateReader;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<OrdersUseCaseResult> GetCoordinatorTimeline(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        if (actor.Role != OrdersRole.Koordynator)
            return PermissionDenied();

        var order = await _db.Set<OrderV2OrderEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == orderId, ct);

        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor);

        var state = await _projectionBuilder.Build(order, actor.Role, includePartnerEmail: false, ct);
        var history = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId)
            .OrderBy(x => x.OccurredAt)
            .ThenBy(x => x.Id)
            .ToListAsync(ct);
        var subcontractorName = await LoadSubcontractorName(state, order.ContractorAccountId, ct);
        var foremanWorkflowSnapshot = await OrderCoordinatorForemanWorkflowSnapshotBuilder.Build(
            _db,
            _foremanHistoryStore,
            _croGasCompletionStateReader,
            orderId,
            ct);
        var warehousemanTask = await BuildWarehousemanTaskSnapshot(state, ct);
        var modernizationProtocolState = await _modernizationProtocolStateReader.Read(orderId, ct);

        var activeStepId = ResolveActiveStep(state, modernizationProtocolState);
        var response = new OrderCoordinatorTimelineResponse(
            OrderId: state.OrderId,
            OrderNumber: state.OrderNumber,
            BusinessStatus: state.BusinessStatus,
            FormStage: state.FormStage,
            ActiveStepId: activeStepId,
            Steps: BuildSteps(activeStepId),
            DecisionItems: history
                .Select(entry => new OrderCoordinatorDecisionItemResponse(
                    ItemId: entry.Id,
                    StepId: MapEventToStep(entry.EventType),
                    EventType: entry.EventType,
                    ActorRole: entry.ActorRole,
                    OccurredAt: entry.OccurredAt.ToString("O"),
                    Payload: OrdersV2PayloadRules.ParsePayload(entry.PayloadJson)))
                .ToList(),
            SpecialistSnapshot: BuildSpecialistSnapshot(state),
            CoordinatorSnapshot: BuildCoordinatorSnapshot(state, subcontractorName),
            ExecutionSnapshot: BuildExecutionSnapshot(state, foremanWorkflowSnapshot, warehousemanTask, modernizationProtocolState),
            InvoiceSnapshot: BuildInvoiceSnapshot(state, modernizationProtocolState));

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    private async Task<string?> LoadSubcontractorName(OrderStateResponse state, Guid contractorAccountId, CancellationToken ct)
    {
        var subcontractorId = state.StageData.DataCollection.CoordinatorCrew.SubcontractorId;
        if (!subcontractorId.HasValue)
            return null;

        var subcontractor = await _db.Set<OrderV2SubcontractorEntity>()
            .AsNoTracking()
            .Where(x => x.ContractorAccountId == contractorAccountId && x.Id == subcontractorId.Value)
            .Select(x => new { x.FirstName, x.LastName })
            .SingleOrDefaultAsync(ct);

        if (subcontractor is null)
            return null;

        var fullName = $"{subcontractor.FirstName} {subcontractor.LastName}".Trim();
        return string.IsNullOrWhiteSpace(fullName) ? null : fullName;
    }

    private static IReadOnlyList<OrderCoordinatorTimelineStepResponse> BuildSteps(string activeStepId)
    {
        var activeIndex = Array.IndexOf(StepIds, activeStepId);
        if (activeIndex < 0)
            activeIndex = 0;

        return StepIds
            .Select((stepId, index) => new OrderCoordinatorTimelineStepResponse(
                StepId: stepId,
                Status: index < activeIndex ? "complete" : index == activeIndex ? "active" : "pending",
                Blockers: index == activeIndex ? BuildBlockers(stepId) : []))
            .ToList();
    }

    private static IReadOnlyList<string> BuildBlockers(string stepId)
        => stepId switch
        {
            "waitingForSpecialistData" => ["SPECIALIST_DATA_INCOMPLETE"],
            "exceptionDecision" => ["EXCEPTION_DECISION_REQUIRED"],
            "warehouseObjects" => ["WAREHOUSE_OBJECTS_REQUIRED"],
            "estimate" => ["ESTIMATE_REQUIRED"],
            "crewAssignment" => ["CREW_ASSIGNMENT_REQUIRED"],
            "executionHandoff" => ["EXECUTION_START_REQUIRED"],
            "workDocumentationReview" => ["WORK_DOCUMENTATION_REVIEW_REQUIRED"],
            "invoice" => ["INVOICE_ISSUE_REQUIRED"],
            "paymentClose" => ["PAYMENT_CLOSE_REQUIRED"],
            _ => [],
        };

    private static string ResolveActiveStep(
        OrderStateResponse state,
        ModernizationProtocolStateSnapshot modernizationProtocol)
    {
        if (state.BusinessStatus == "Zamkniete")
            return "completed";

        if (state.BusinessStatus == "WRealizacji")
            return "workDocumentationReview";

        if (state.BusinessStatus == "WystawianieFaktury")
        {
            if (!modernizationProtocol.IsApproved)
                return "workDocumentationReview";

            return IsInvoiceIssued(state.StageData.Invoice.InvoiceIssued) ? "paymentClose" : "invoice";
        }

        if (state.BusinessStatus == "FakturaWystawiona")
            return "paymentClose";

        if (state.AwaitingExceptionDecision)
            return "exceptionDecision";

        var technical = state.StageData.DataCollection.SpecialistTechnical;
        if (!technical.Complete)
            return "waitingForSpecialistData";

        var coordinatorStage = state.StageData.DataCollection.CoordinatorStage2;
        if (coordinatorStage.WarehouseObjectsRequired && !coordinatorStage.WarehouseObjectsSatisfied)
            return "warehouseObjects";

        var coordinator = state.StageData.DataCollection.CoordinatorCrew;
        if (string.IsNullOrWhiteSpace(coordinator.EstimatedAmount))
            return "estimate";

        if (!coordinatorStage.CoordinatorInputsSatisfied || !coordinatorStage.SubcontractorCrewSatisfied)
            return "crewAssignment";

        if (state.BusinessStatus == "Gotowe72h" || state.BusinessStatus == "Kara72h")
            return "executionHandoff";

        return "waitingForSpecialistData";
    }

    private static string MapEventToStep(string eventType)
        => eventType switch
        {
            "OrderCreated" or "MinimumDataSubmitted" or "TechnicalDataUpdated" or "TechnicalDataCompleted" => "waitingForSpecialistData",
            "OrderEnteredExceptionMode" or "ExceptionApprovedByCoordinator" or "ExceptionRejectedByCoordinator" => "exceptionDecision",
            "CoordinatorWarehouseDeliveryObjectsUpdated" or "CoordinatorDisposalObjectsUpdated" => "warehouseObjects",
            "CoordinatorDataCollectionUpdated" or "CoordinatorCroGasConfirmed" => "estimate",
            "SubcontractorAssigned" or "SubcontractorAssignmentRevoked" or "CrewCompletedBySubcontractor" => "crewAssignment",
            "ExecutionStarted" => "executionHandoff",
            "GeneratedWorkDocumentationPdfUpdated"
                or "WorkDocumentationApproved"
                or "WorkDocumentationSealed"
                or "ExecutionMarkedDone" => "workDocumentationReview",
            "ModernizationProtocolUpdated" => "workDocumentationReview",
            "SettlementSummaryUpdated" or "InvoiceStageUpdated" or "InvoiceMarkedIssued" => "invoice",
            "OrderClosed" => "paymentClose",
            _ when ForemanHistoryEventKindPersistenceMapper.IsForemanWireEvent(eventType) => "workDocumentationReview",
            _ when eventType.StartsWith("GeneratedWorkDocumentation", StringComparison.Ordinal) => "workDocumentationReview",
            _ when eventType.StartsWith("WorkDocumentation", StringComparison.Ordinal) => "workDocumentationReview",
            _ when eventType.StartsWith("WorkDocumentation", StringComparison.Ordinal) => "workDocumentationReview",
            _ when eventType.StartsWith("ExecutionMarked", StringComparison.Ordinal) => "workDocumentationReview",
            _ when eventType.StartsWith("Settlement", StringComparison.Ordinal) => "invoice",
            _ when eventType.StartsWith("Invoice", StringComparison.Ordinal) => "invoice",
            _ => "waitingForSpecialistData",
        };

    private static OrderCoordinatorSpecialistSnapshotResponse BuildSpecialistSnapshot(OrderStateResponse state)
    {
        var technical = state.StageData.DataCollection.SpecialistTechnical;
        return new OrderCoordinatorSpecialistSnapshotResponse(
            DataComplete: technical.Complete,
            ActivityDescription: technical.ActivityDescription,
            KeysLocation: technical.KeysLocation,
            OldTechnologyPdf: technical.OldTechnologyPdf,
            NewTechnologyPdf: technical.NewTechnologyPdf,
            WorkGuidelines: technical.WorkGuidelines,
            CopperInstallationScope: technical.CopperInstallationScope,
            AggregatesLocation: technical.AggregatesLocation,
            AggregatesLocationAttachmentStoredPath: technical.AggregatesLocationAttachmentStoredPath,
            AggregatesLocationAttachmentFileName: technical.AggregatesLocationAttachmentFileName,
            AggregatesLocationAttachmentContentType: technical.AggregatesLocationAttachmentContentType,
            CrewWorkLimitations: technical.CrewWorkLimitations,
            ItemsToTake: technical.ItemsToTake,
            WarehouseTransportRequired: technical.WarehouseTransportRequired,
            ItemsToWarehouse: technical.ItemsToWarehouse,
            WarehousemanId: technical.WarehousemanId,
            WarehousemanName: technical.WarehousemanName,
            WarehouseRequestedObjects: technical.WarehouseRequestedObjects,
            AdditionalInformation: technical.AdditionalInformation);
    }

    private static OrderCoordinatorSnapshotResponse BuildCoordinatorSnapshot(
        OrderStateResponse state,
        string? subcontractorName)
    {
        var coordinator = state.StageData.DataCollection.CoordinatorCrew;
        var coordinatorStage = state.StageData.DataCollection.CoordinatorStage2;
        return new OrderCoordinatorSnapshotResponse(
            CoordinatorStage2State: coordinatorStage.State,
            DataComplete: coordinatorStage.Complete,
            EstimatedAmount: coordinator.EstimatedAmount,
            CroRequired: coordinator.CollectGasForCro,
            CroQuantityKg: null,
            CrewMode: coordinator.Delegated || coordinator.SubcontractorId.HasValue ? "subcontractor" : "own",
            SubcontractorAssigned: state.SubcontractorAssigned,
            SubcontractorId: coordinator.SubcontractorId,
            SubcontractorName: subcontractorName,
            ForemanWorkerId: coordinator.ForemanWorkerId,
            Foreman: coordinator.Foreman,
            WorkerIds: coordinator.WorkerIds,
            Workers: coordinator.Workers,
            WarehouseDeliveryObjects: state.StageData.DataCollection.WarehouseDeliveryObjects
                .Select(item => new OrderCoordinatorWarehouseObjectSnapshotResponse(
                    ObjectId: item.ObjectId,
                    Name: item.Name,
                    Tag: item.Tag,
                    Status: item.Status,
                    TransportToWarehouse: item.TransportToWarehouse,
                    Sequence: item.Sequence))
                .ToList());
    }

    private async Task<OrderCoordinatorWarehousemanTaskSnapshotResponse?> BuildWarehousemanTaskSnapshot(
        OrderStateResponse state,
        CancellationToken ct)
    {
        var technical = state.StageData.DataCollection.SpecialistTechnical;
        if (!technical.WarehouseTransportRequired || !technical.WarehousemanId.HasValue)
            return null;

        var summary = await _warehousemanTaskStateReader.GetTaskSummary(state.OrderId, technical.WarehousemanId.Value, ct);
        return new OrderCoordinatorWarehousemanTaskSnapshotResponse(
            Status: summary.Status,
            CanCancel: string.Equals(summary.Status, "open", StringComparison.Ordinal)
                       && state.BusinessStatus == "Zamkniete",
            CompletedAt: summary.CompletedAt,
            CancelledAt: summary.CancelledAt,
            CompletedObjects: summary.CompletedObjects,
            TotalObjects: summary.TotalObjects);
    }

    private static OrderCoordinatorExecutionSnapshotResponse BuildExecutionSnapshot(
        OrderStateResponse state,
        OrderCoordinatorForemanWorkflowSnapshotResponse foremanWorkflow,
        OrderCoordinatorWarehousemanTaskSnapshotResponse? warehousemanTask,
        ModernizationProtocolStateSnapshot modernizationProtocol)
    {
        var execution = state.StageData.Execution;
        return new OrderCoordinatorExecutionSnapshotResponse(
            ExecutionStartedAt: execution.ExecutionStartedAt,
            ExecutionDoneAt: execution.ExecutionDoneAt,
            ForemanWorkflowStatus: state.ForemanWorkflowStatus,
            WorkDocumentationReadyForSealing: execution.GeneratedWorkDocumentationPdf is { IsDraft: false, IsStale: false }
                && execution.WorkDocumentationApproval is { IsValid: true },
            GeneratedWorkDocumentationPdf: execution.GeneratedWorkDocumentationPdf is null
                ? null
                : new OrderCoordinatorGeneratedWorkDocumentationPdfSnapshotResponse(
                    FileName: execution.GeneratedWorkDocumentationPdf.FileName,
                    GeneratedAtUtc: execution.GeneratedWorkDocumentationPdf.GeneratedAtUtc,
                    IsDraft: execution.GeneratedWorkDocumentationPdf.IsDraft,
                    IsStale: execution.GeneratedWorkDocumentationPdf.IsStale,
                    Status: execution.GeneratedWorkDocumentationPdf.Status),
            WorkDocumentationApproval: execution.WorkDocumentationApproval is null
                ? null
                : new OrderWorkDocumentationApprovalSnapshotResponse(
                    State: execution.WorkDocumentationApproval.State,
                    ApprovedAtUtc: execution.WorkDocumentationApproval.ApprovedAtUtc,
                    IsValid: execution.WorkDocumentationApproval.IsValid),
            SealedWorkDocumentationPdf: execution.SealedWorkDocumentationPdf is null
                ? null
                : new OrderCoordinatorSealedWorkDocumentationPdfSnapshotResponse(
                    FileName: execution.SealedWorkDocumentationPdf.FileName,
                    SealedAtUtc: execution.SealedWorkDocumentationPdf.SealedAtUtc,
                    Status: execution.SealedWorkDocumentationPdf.Status),
            WarehousemanTask: warehousemanTask,
            ForemanWorkflow: foremanWorkflow,
            ModernizationProtocol: BuildModernizationProtocolSnapshot(modernizationProtocol));
    }

    private static OrderCoordinatorModernizationProtocolSnapshotResponse BuildModernizationProtocolSnapshot(
        ModernizationProtocolStateSnapshot snapshot)
    {
        var state = ResolveModernizationProtocolState(snapshot);
        return new OrderCoordinatorModernizationProtocolSnapshotResponse(
            State: state,
            GeneratedFileName: snapshot.GeneratedFileName,
            GeneratedAtUtc: snapshot.GeneratedAtUtc,
            SignedFileName: snapshot.SignedFileName,
            SignedPackageKind: snapshot.SignedPackageKind,
            SignedFilesCount: snapshot.SignedFilesCount,
            SignedSubmittedAtUtc: snapshot.SignedSubmittedAtUtc,
            ApprovedAtUtc: snapshot.SignedApprovedAtUtc,
            LastUpdatedAtUtc: snapshot.SignedApprovedAtUtc
                ?? snapshot.RevisionRequestedAtUtc
                ?? snapshot.SignedSubmittedAtUtc
                ?? snapshot.GeneratedAtUtc,
            CoordinatorComment: snapshot.CoordinatorComment,
            RevisionRequestedAtUtc: snapshot.RevisionRequestedAtUtc);
    }

    private static string ResolveModernizationProtocolState(ModernizationProtocolStateSnapshot snapshot)
    {
        if (snapshot.IsApproved) return "approved";
        if (snapshot.HasSignedSubmission && snapshot.IsRevisionRequested) return "revision-requested";
        if (snapshot.HasSignedSubmission && snapshot.IsPending) return "signed-pending-review";
        if (snapshot.IsGenerated) return "awaiting-signature";
        return "not-generated";
    }

    private static OrderCoordinatorInvoiceSnapshotResponse BuildInvoiceSnapshot(
        OrderStateResponse state,
        ModernizationProtocolStateSnapshot modernizationProtocol)
    {
        var invoice = state.StageData.Invoice;
        var invoiceIssued = IsInvoiceIssued(invoice.InvoiceIssued);

        return new OrderCoordinatorInvoiceSnapshotResponse(
            InvoiceIssued: invoiceIssued,
            ModernizationProtocolApproved: modernizationProtocol.IsApproved,
            CanIssueInvoice: state.BusinessStatus == "WystawianieFaktury" && modernizationProtocol.IsApproved && !invoiceIssued,
            PaymentCompleted: state.BusinessStatus == "Zamkniete");
    }

    private static bool IsInvoiceIssued(string value)
        => value.Equals("Tak", StringComparison.OrdinalIgnoreCase)
           || value.Equals("true", StringComparison.OrdinalIgnoreCase)
           || value.Equals("issued", StringComparison.OrdinalIgnoreCase);

    private static OrdersUseCaseResult PermissionDenied()
        => new OrdersUseCaseResult.Forbidden(
            Results.Json(
                new
                {
                    code = "PERMISSION_DENIED",
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = "orders.coordinator-timeline" },
                        new { field = "action", message = "read" },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status404NotFound));
}
