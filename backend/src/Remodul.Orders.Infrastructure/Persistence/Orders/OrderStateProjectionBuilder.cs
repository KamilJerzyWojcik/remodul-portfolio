using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderStateProjectionBuilder(
    DbContext db,
    OrderStateContactProjectionBuilder contactProjectionBuilder,
    OrderStateHistoryEntryReader historyEntryReader,
    OrderStateWorkDocumentationProjectionBuilder workDocumentationProjectionBuilder,
    OrderStateWarehouseDeliveryProjectionBuilder warehouseDeliveryProjectionBuilder,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    IOrderForemanHistoryStore foremanHistoryStore)
{
    private readonly DbContext _db = db;
    private readonly OrderStateContactProjectionBuilder _contactProjectionBuilder = contactProjectionBuilder;
    private readonly OrderStateHistoryEntryReader _historyEntryReader = historyEntryReader;
    private readonly OrderStateWorkDocumentationProjectionBuilder _workDocumentationProjectionBuilder = workDocumentationProjectionBuilder;
    private readonly OrderStateWarehouseDeliveryProjectionBuilder _warehouseDeliveryProjectionBuilder = warehouseDeliveryProjectionBuilder;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;

    public async Task<OrderStateResponse> Build(OrderV2OrderEntity order, OrdersRole viewerRole, bool includePartnerEmail, CancellationToken ct)
    {
        var companyNames = await _contactProjectionBuilder.LoadCompanyNames(order, ct);
        var createdBySpecialist = order.CreatedBySpecialistAccountId.HasValue
            ? OrderSpecialistAccountProjection.Build(await _iamOrdersAccountManagementPort.GetById(order.CreatedBySpecialistAccountId.Value, ct))
            : null;

        var awaiting = order.ExceptionMode
                       && !await _db.Set<OrderV2ExceptionDecisionEntity>().AsNoTracking().AnyAsync(x => x.OrderId == order.Id, ct);
        var assignment = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.OrderId == order.Id && x.ContractorAccountId == order.ContractorAccountId, ct);

        var orderCreatedEntry = await _historyEntryReader.GetLatest(order.Id, "OrderCreated", ct);
        var technicalEntry = await _historyEntryReader.GetLatest(order.Id, "TechnicalDataUpdated", ct);
        var coordinatorDataEntry = await _historyEntryReader.GetLatest(order.Id, "CoordinatorDataCollectionUpdated", ct);
        var settlementEntry = await _historyEntryReader.GetLatest(order.Id, "SettlementSummaryUpdated", ct);
        var invoiceStageEntry = await _historyEntryReader.GetLatest(order.Id, "InvoiceStageUpdated", ct);
        var executionStartedEntry = await _historyEntryReader.GetLatest(order.Id, "ExecutionStarted", ct);
        var executionDoneEntry = await _historyEntryReader.GetLatest(order.Id, "ExecutionMarkedDone", ct);
        var invoiceMarkedIssuedEntry = await _historyEntryReader.GetLatest(order.Id, "InvoiceMarkedIssued", ct);
        var foremanIssueTowarReported = await _foremanHistoryStore.Exists(order.Id, ForemanHistoryEventKind.IssueTowarReported, ct);
        var foremanScopeIssueReportedCount = await _foremanHistoryStore.Count(order.Id, ForemanHistoryEventKind.IssueScopeReported, ct);
        var foremanScopeIssueDecidedCount = await _foremanHistoryStore.Count(order.Id, ForemanHistoryEventKind.IssueScopeDecided, ct);
        var workflowStateEntity = await OrderForemanWorkflowStateStore.GetOrCreate(_db, order, ct);
        var workflowState = OrderForemanWorkflowStateStore.ToState(workflowStateEntity);

        var orderCreatedPayload = OrdersV2PayloadRules.ParsePayload(orderCreatedEntry?.PayloadJson);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
        var coordinatorDataPayload = OrdersV2PayloadRules.ParsePayload(coordinatorDataEntry?.PayloadJson);
        var settlementPayload = OrdersV2PayloadRules.ParsePayload(settlementEntry?.PayloadJson);
        var invoicePayload = OrdersV2PayloadRules.ParsePayload(invoiceStageEntry?.PayloadJson);

        var location = OrdersV2PayloadRules.ResolveOrderLocation(order.Location, orderCreatedPayload);
        var partnerContact = await _contactProjectionBuilder.BuildPartnerContact(order, includePartnerEmail, ct);
        var coordinatorContact = await _contactProjectionBuilder.BuildCoordinatorContact(order.Id, ct);

        var specialistTechnical = new OrderTechnicalStageDataResponse(
            ActivityDescription: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "activityDescription"),
            KeysLocation: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "keysLocation"),
            OldTechnologyPdf: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "oldTechnologyPdf"),
            NewTechnologyPdf: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "newTechnologyPdf"),
            WorkGuidelines: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "workGuidelines"),
            CopperInstallationScope: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "copperInstallationScope"),
            AggregatesLocation: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocation"),
            AggregatesLocationAttachmentStoredPath: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocationAttachmentStoredPath"),
            AggregatesLocationAttachmentFileName: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocationAttachmentFileName"),
            AggregatesLocationAttachmentContentType: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "aggregatesLocationAttachmentContentType"),
            CrewWorkLimitations: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "crewWorkLimitations"),
            ItemsToTake: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "itemsToTake"),
            WarehouseTransportRequired: OrdersV2PayloadRules.ReadPayloadBool(technicalPayload, "warehouseTransportRequired"),
            ItemsToWarehouse: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "itemsToWarehouse"),
            WarehousemanId: OrdersV2PayloadRules.ReadPayloadGuid(technicalPayload, "warehousemanId"),
            WarehousemanName: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "warehousemanName"),
            WarehouseRequestedObjects: OrdersV2PayloadRules.ReadWarehouseRequestedObjects(technicalPayload),
            AdditionalTechnicalAttachments: OrdersV2PayloadRules.ReadTechnicalAdditionalAttachments(technicalPayload)
                .Select(attachment => new OrderTechnicalAdditionalAttachmentResponse(
                    attachment.AttachmentId,
                    attachment.FileName,
                    attachment.ContentType,
                    attachment.SizeBytes,
                    attachment.UploadedAtUtc))
                .ToList(),
            AdditionalInformation: OrdersV2PayloadRules.ReadPayloadString(technicalPayload, "additionalInformation"),
            Complete: OrdersV2PayloadRules.HasCompleteTechnicalData(technicalPayload, OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields));

        var warehouseDeliveryObjectResponses = await _warehouseDeliveryProjectionBuilder.Build(order, ct);

        var coordinatorWorkerIds = OrdersV2PayloadRules.ReadPayloadGuidList(coordinatorDataPayload, "workerIds");
        var coordinatorForemanWorkerId = OrdersV2PayloadRules.ReadPayloadGuid(coordinatorDataPayload, "foremanWorkerId");
        var estimatedAmount = OrdersV2PayloadRules.ReadPayloadString(coordinatorDataPayload, "estimatedAmount");
        var collectGasForCro = OrdersV2PayloadRules.ReadPayloadBool(coordinatorDataPayload, "collectGasForCro");
        if (string.IsNullOrWhiteSpace(estimatedAmount))
            estimatedAmount = OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "demolitionAmount");

        var resolvedCoordinatorForeman = OrdersV2PayloadRules.ReadPayloadString(coordinatorDataPayload, "foreman");
        var resolvedCoordinatorWorkers = OrdersV2PayloadRules.ReadPayloadString(coordinatorDataPayload, "workers");
        if (OrderCrewStatusMapper.TryParse(assignment?.CrewStatus, out var crewStatus) && crewStatus == OrderCrewStatus.Completed)
        {
            var completionEntry = await _historyEntryReader.GetLatest(order.Id, "CrewCompletedBySubcontractor", ct);
            var completionPayload = OrdersV2PayloadRules.ParsePayload(completionEntry?.PayloadJson);
            var completionForemanName = OrdersV2PayloadRules.ReadPayloadString(completionPayload, "foremanName");
            var completionWorkerNames = OrdersV2PayloadRules.ReadPayloadStringList(completionPayload, "workerNames");
            var completionForemanWorkerId = OrdersV2PayloadRules.ReadPayloadGuid(completionPayload, "foremanWorkerId");
            var completionWorkerIds = OrdersV2PayloadRules.ReadPayloadGuidList(completionPayload, "workerIds");

            var idsToResolve = completionWorkerIds.ToHashSet();
            if (completionForemanWorkerId.HasValue)
                idsToResolve.Add(completionForemanWorkerId.Value);
            var resolvedNamesById = idsToResolve.Count == 0
                ? new Dictionary<Guid, string>()
                : await _db.Set<OrderV2WorkerEntity>()
                    .AsNoTracking()
                    .Where(x => x.ContractorAccountId == order.ContractorAccountId && idsToResolve.Contains(x.Id))
                    .ToDictionaryAsync(x => x.Id, x => $"{x.FirstName} {x.LastName}".Trim(), ct);

            if (string.IsNullOrWhiteSpace(resolvedCoordinatorForeman))
            {
                resolvedCoordinatorForeman = !string.IsNullOrWhiteSpace(completionForemanName)
                    ? completionForemanName
                    : completionForemanWorkerId.HasValue && resolvedNamesById.TryGetValue(completionForemanWorkerId.Value, out var workerName)
                        ? workerName
                        : completionForemanWorkerId?.ToString() ?? string.Empty;
            }

            if (string.IsNullOrWhiteSpace(resolvedCoordinatorWorkers))
            {
                if (completionWorkerNames.Count > 0)
                {
                    resolvedCoordinatorWorkers = string.Join(", ", completionWorkerNames);
                }
                else if (completionWorkerIds.Count > 0)
                {
                    resolvedCoordinatorWorkers = string.Join(", ", completionWorkerIds.Select(id =>
                        resolvedNamesById.TryGetValue(id, out var workerName) ? workerName : id.ToString()));
                }
            }
        }

        var coordinatorCrewComplete = OrdersV2PayloadRules.HasCompleteCoordinatorData(coordinatorDataPayload, assignment is not null);
        var coordinatorCrew = new OrderCoordinatorDataCollectionStageDataResponse(
            SubcontractorId: assignment?.SubcontractorId ?? OrdersV2PayloadRules.ReadPayloadGuid(coordinatorDataPayload, "subcontractorId"),
            Delegated: assignment is not null,
            EstimatedAmount: estimatedAmount,
            CollectGasForCro: collectGasForCro,
            Foreman: resolvedCoordinatorForeman,
            Workers: resolvedCoordinatorWorkers,
            ForemanWorkerId: coordinatorForemanWorkerId,
            WorkerIds: coordinatorWorkerIds,
            CrewStatus: assignment?.CrewStatus,
            Complete: coordinatorCrewComplete);
        var coordinatorStage2 = CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete: specialistTechnical.Complete,
            warehouseObjectsRequired: specialistTechnical.WarehouseTransportRequired,
            warehouseObjectsSatisfied: !specialistTechnical.WarehouseTransportRequired || warehouseDeliveryObjectResponses.Count > 0,
            delegationActive: assignment is not null,
            coordinatorInputsSatisfied: coordinatorCrewComplete,
            subcontractorCrewSatisfied: assignment is null
                                      || (OrderCrewStatusMapper.TryParse(assignment.CrewStatus, out var assignmentCrewStatus)
                                          && assignmentCrewStatus == OrderCrewStatus.Completed));

        var workDocumentationStoredPath = OrdersV2FileStorageRules.ResolveWorkDocumentationStoredPath(settlementPayload);
        var workDocumentationFileName = OrdersV2FileStorageRules.ResolveWorkDocumentationFileName(settlementPayload, workDocumentationStoredPath);
        var generatedWorkDocumentationPdf = await _workDocumentationProjectionBuilder.BuildGeneratedWorkDocumentationPdf(order.Id, ct);
        var workDocumentationApproval = await _workDocumentationProjectionBuilder.BuildWorkDocumentationApproval(order.Id, ct);
        var sealedWorkDocumentationPdf = await _workDocumentationProjectionBuilder.BuildSealedWorkDocumentationPdf(order.Id, ct);
        var executionData = new OrderExecutionStageDataResponse(
            DemolitionAmount: OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "demolitionAmount"),
            WorkDocumentationPdf: OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "workDocumentationPdf"),
            WorkDocumentationFileName: workDocumentationFileName,
            WorkDocumentationStoredPath: workDocumentationStoredPath,
            GeneratedWorkDocumentationPdf: generatedWorkDocumentationPdf,
            WorkDocumentationApproval: workDocumentationApproval,
            SealedWorkDocumentationPdf: sealedWorkDocumentationPdf,
            ExecutionStartedAt: executionStartedEntry?.OccurredAt.ToString("O"),
            ExecutionDoneAt: executionDoneEntry?.OccurredAt.ToString("O"));

        var invoiceIssued = OrdersV2PayloadRules.ReadPayloadString(invoicePayload, "invoiceIssued");
        if (string.IsNullOrWhiteSpace(invoiceIssued))
            invoiceIssued = OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "invoiceIssued");
        if (string.IsNullOrWhiteSpace(invoiceIssued) && invoiceMarkedIssuedEntry is not null)
            invoiceIssued = "Tak";

        var invoiceData = new OrderInvoiceStageDataResponse(
            InvoiceIssued: invoiceIssued,
            WorkDocumentationPdf: OrdersV2PayloadRules.ReadPayloadString(settlementPayload, "workDocumentationPdf"),
            WorkDocumentationFileName: workDocumentationFileName,
            WorkDocumentationStoredPath: workDocumentationStoredPath,
            GeneratedWorkDocumentationPdf: generatedWorkDocumentationPdf,
            WorkDocumentationApproval: workDocumentationApproval,
            SealedWorkDocumentationPdf: sealedWorkDocumentationPdf);

        var stageData = new OrderStageDataResponse(
            Initialization: new OrderInitializationStageDataResponse(
                Location: location,
                SapNumber: OrdersV2PayloadRules.ReadPayloadString(orderCreatedPayload, "sapNumber"),
                PartnerId: OrdersV2PayloadRules.ReadPayloadGuid(orderCreatedPayload, "partnerId"),
                SpecialistAccountId: OrdersV2PayloadRules.ReadPayloadGuid(orderCreatedPayload, "specialistAccountId")),
            DataCollection: new OrderDataCollectionStageDataResponse(
                SpecialistTechnical: specialistTechnical,
                WarehouseDeliveryObjects: warehouseDeliveryObjectResponses,
                CoordinatorCrew: coordinatorCrew,
                CoordinatorStage2: new OrderCoordinatorStage2ProgressResponse(
                    State: coordinatorStage2.State.ToString(),
                    WarehouseObjectsRequired: coordinatorStage2.WarehouseObjectsRequired,
                    WarehouseObjectsSatisfied: coordinatorStage2.WarehouseObjectsSatisfied,
                    CoordinatorInputsSatisfied: coordinatorStage2.CoordinatorInputsSatisfied,
                    SubcontractorCrewSatisfied: coordinatorStage2.SubcontractorCrewSatisfied,
                    Complete: coordinatorStage2.Complete)),
            Execution: executionData,
            Invoice: invoiceData);
        var foremanWorkflowStatus = OrderForemanWorkflowStatusProjection.ComputeVisibleStatus(
            order.BusinessStatus,
            workflowState,
            foremanIssueTowarReported,
            foremanScopeIssueReportedCount > foremanScopeIssueDecidedCount);

        return new OrderStateResponse(
            OrderId: order.Id,
            OrderNumber: order.OrderNumber,
            ExecutionDate: order.ExecutionDate.ToString("yyyy-MM-dd"),
            Location: location,
            ClientCompanyName: companyNames.ClientCompanyName,
            ContractorCompanyName: companyNames.ContractorCompanyName,
            FormStage: order.FormStage,
            BusinessStatus: order.BusinessStatus,
            ForemanWorkflowStatus: foremanWorkflowStatus,
            ExceptionMode: order.ExceptionMode,
            AwaitingExceptionDecision: awaiting,
            SubcontractorAssigned: assignment is not null,
            CrewStatus: assignment?.CrewStatus,
            CoordinatorContact: coordinatorContact,
            PartnerContact: partnerContact,
            CreatedBySpecialist: createdBySpecialist,
            WarehousemanTask: null,
            StageData: stageData);
    }

}
