using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersListQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService,
    IOrderForemanHistoryStore foremanHistoryStore,
    IIamOrdersAccountManagementPort iamOrdersAccountManagementPort,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private readonly IIamOrdersAccountManagementPort _iamOrdersAccountManagementPort = iamOrdersAccountManagementPort;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<OrdersUseCaseResult> ListOrders(
        OrdersActorContext actor,
        string? status,
        bool? requiresAction,
        CancellationToken ct)
    {
        var query = await _scopeService.BuildScopedOrdersQuery(actor, ct);
        Dictionary<Guid, DateTimeOffset?> foremanAssignedAtByOrderId = [];

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(x => x.BusinessStatus == status);

        List<OrderV2OrderEntity> orders;
        if (actor.Role == OrdersRole.Podwykonawca)
        {
            orders = await query.ToListAsync(ct);
            var scopedOrderIds = orders.Select(order => order.Id).ToList();
            foremanAssignedAtByOrderId = await _db.Set<OrderV2MobileAssignmentEntity>()
                .AsNoTracking()
                .Where(x => scopedOrderIds.Contains(x.OrderId) && x.AssignmentType == "Subcontractor")
                .GroupBy(x => x.OrderId)
                .Select(group => new
                {
                    OrderId = group.Key,
                    AssignedAt = (DateTimeOffset?)group.Max(x => x.AssignedAt),
                })
                .ToDictionaryAsync(x => x.OrderId, x => x.AssignedAt, ct);

            orders = orders
                .OrderBy(order => order.ExecutionDate)
                .ThenBy(order => foremanAssignedAtByOrderId.GetValueOrDefault(order.Id) ?? order.CreatedAt)
                .ThenBy(order => order.OrderNumber)
                .ThenBy(order => order.Id)
                .ToList();
        }
        else
        {
            orders = await query
                .OrderBy(x => x.ExecutionDate)
                .ThenBy(x => x.OrderNumber)
                .ToListAsync(ct);
        }

        var orderIds = orders.Select(o => o.Id).ToList();
        var approvedProtocolOrderIds = await _modernizationProtocolStateReader.ReadApprovedByOrderIds(orderIds, ct);
        var partnerIds = orders.Select(o => o.PartnerId).Distinct().ToList();
        var createdBySpecialistIds = orders
            .Select(o => o.CreatedBySpecialistAccountId)
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Distinct()
            .ToList();
        IReadOnlyDictionary<Guid, IamOrdersAccountModel> createdBySpecialistById = createdBySpecialistIds.Count == 0
            ? new Dictionary<Guid, IamOrdersAccountModel>()
            : await _iamOrdersAccountManagementPort.GetByIds(createdBySpecialistIds, ct);
        var workflowStateByOrderId = await _db.Set<OrderV2ForemanWorkflowStateEntity>()
            .Where(x => orderIds.Contains(x.OrderId))
            .ToDictionaryAsync(x => x.OrderId, ct);
        foreach (var order in orders.Where(order => !workflowStateByOrderId.ContainsKey(order.Id)))
        {
            workflowStateByOrderId[order.Id] = await OrderForemanWorkflowStateStore.GetOrCreate(_db, order, ct);
        }

        var assignmentByOrderId = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId))
            .ToDictionaryAsync(x => x.OrderId, x => x.CrewStatus, ct);
        var warehouseObjectCountByOrderId = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.TransportToWarehouse)
            .GroupBy(x => x.OrderId)
            .Select(group => new { OrderId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(x => x.OrderId, x => x.Count, ct);

        var exceptionDecisionOrderIds = await _db.Set<OrderV2ExceptionDecisionEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId))
            .Select(x => x.OrderId)
            .ToHashSetAsync(ct);

        var coordinatorEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var technicalEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == "TechnicalDataUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var orderCreatedEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == "OrderCreated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var generatedWorkDocumentationEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == "GeneratedWorkDocumentationPdfUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var approvalEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == "WorkDocumentationApproved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var sealedWorkDocumentationEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIds.Contains(x.OrderId) && x.EventType == OrdersHistoryEventTypeMapper.ToWire(OrdersHistoryEventType.WorkDocumentationSealed))
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var beforeDecisionEntries = await _foremanHistoryStore.FindEventPayloads(orderIds, ForemanHistoryEventKind.BeforePartnerDecided, ct);
        var towarIssueOrderIds = (await _foremanHistoryStore.FindEventPayloads(orderIds, ForemanHistoryEventKind.IssueTowarReported, ct))
            .Select(x => x.OrderId)
            .ToHashSet();
        var scopeIssueReportedCounts = await _foremanHistoryStore.CountByOrderIds(orderIds, ForemanHistoryEventKind.IssueScopeReported, ct);
        var scopeIssueDecidedCounts = await _foremanHistoryStore.CountByOrderIds(orderIds, ForemanHistoryEventKind.IssueScopeDecided, ct);

        var latestCoordinatorEntryByOrderId = coordinatorEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var latestTechnicalEntryByOrderId = technicalEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var orderCreatedEntryByOrderId = orderCreatedEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var latestGeneratedWorkDocumentationByOrderId = generatedWorkDocumentationEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => OrdersGeneratedWorkDocumentationPdfPayloads.Parse(x.FirstOrDefault()?.PayloadJson));
        var latestApprovalByOrderId = approvalEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => OrdersWorkDocumentationApprovalPayloads.Parse(x.FirstOrDefault()?.PayloadJson));
        var latestSealedWorkDocumentationByOrderId = sealedWorkDocumentationEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => OrdersSealedWorkDocumentationPdfPayloads.Parse(x.FirstOrDefault()?.PayloadJson));
        var latestBeforeDecisionEntryByOrderId = beforeDecisionEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var coordinatorPayloadByOrderId = latestCoordinatorEntryByOrderId
            .ToDictionary(x => x.Key, x => OrdersV2PayloadRules.ParsePayload(x.Value?.PayloadJson));
        var technicalPayloadByOrderId = latestTechnicalEntryByOrderId
            .ToDictionary(x => x.Key, x => OrdersV2PayloadRules.ParsePayload(x.Value?.PayloadJson));

        var warehousemanIds = technicalPayloadByOrderId.Values
            .Select(payload => OrdersV2PayloadRules.ReadPayloadGuid(payload, "warehousemanId"))
            .Where(value => value.HasValue)
            .Select(value => value!.Value)
            .Distinct()
            .ToList();
        var clientTenantIds = orders.Select(order => order.ClientAccountId).Distinct().ToList();
        var warehousemanContacts = warehousemanIds.Count == 0
            ? new List<OrderV2WarehousemanContactEntity>()
            : await _db.Set<OrderV2WarehousemanContactEntity>()
                .AsNoTracking()
                .Where(x => warehousemanIds.Contains(x.AccountId) && clientTenantIds.Contains(x.TenantAccountId))
                .ToListAsync(ct);
        var warehousemanContactsByScope = warehousemanContacts
            .ToDictionary(x => (x.TenantAccountId, x.AccountId));

        var foremanWorkerIds = coordinatorPayloadByOrderId.Values
            .Select(payload => OrdersV2PayloadRules.ReadPayloadGuid(payload, "foremanWorkerId"))
            .Where(value => value.HasValue)
            .Select(value => value!.Value)
            .Distinct()
            .ToList();
        var contractorTenantIds = orders.Select(order => order.ContractorAccountId).Distinct().ToList();
        var foremanContacts = foremanWorkerIds.Count == 0
            ? new List<OrderV2WorkerEntity>()
            : await _db.Set<OrderV2WorkerEntity>()
                .AsNoTracking()
                .Where(x => foremanWorkerIds.Contains(x.Id) && contractorTenantIds.Contains(x.ContractorAccountId))
                .ToListAsync(ct);
        var foremanContactsByScope = foremanContacts
            .ToDictionary(x => (x.ContractorAccountId, x.Id));

        var workDocumentationReadyForSealingByOrderId = new Dictionary<Guid, bool>();
        foreach (var order in orders)
        {
            latestGeneratedWorkDocumentationByOrderId.TryGetValue(order.Id, out var generatedWorkDocumentationPdf);
            latestApprovalByOrderId.TryGetValue(order.Id, out var approval);
            latestSealedWorkDocumentationByOrderId.TryGetValue(order.Id, out var sealedWorkDocumentationPdf);

            if (sealedWorkDocumentationPdf is not null
                || !string.Equals(order.BusinessStatus, "WRealizacji", StringComparison.Ordinal)
                || generatedWorkDocumentationPdf is null
                || approval is null
                || generatedWorkDocumentationPdf.IsDraft)
            {
                workDocumentationReadyForSealingByOrderId[order.Id] = false;
                continue;
            }

            var snapshot = await _workDocumentationSnapshotService.Build(order.Id, ct);
            workDocumentationReadyForSealingByOrderId[order.Id] = snapshot is not null
                && string.Equals(generatedWorkDocumentationPdf.SourceFingerprint, snapshot.Fingerprint, StringComparison.Ordinal)
                && string.Equals(approval.ApprovedSourceFingerprint, snapshot.Fingerprint, StringComparison.Ordinal);
        }
        var partnerContactsByAccountId = await _db.Set<OrderV2PartnerContactEntity>()
            .AsNoTracking()
            .Where(x => partnerIds.Contains(x.AccountId))
            .ToDictionaryAsync(x => x.AccountId, ct);

        var rows = orders.Select(order =>
        {
            latestCoordinatorEntryByOrderId.TryGetValue(order.Id, out var coordinatorEntry);
            latestTechnicalEntryByOrderId.TryGetValue(order.Id, out var technicalEntry);
            orderCreatedEntryByOrderId.TryGetValue(order.Id, out var orderCreatedEntry);
            latestBeforeDecisionEntryByOrderId.TryGetValue(order.Id, out var beforeDecisionEntry);
            partnerContactsByAccountId.TryGetValue(order.PartnerId, out var partnerContact);
            foremanAssignedAtByOrderId.TryGetValue(order.Id, out var assignedAt);
            latestGeneratedWorkDocumentationByOrderId.TryGetValue(order.Id, out var generatedWorkDocumentationPdf);
            latestApprovalByOrderId.TryGetValue(order.Id, out var approval);
            latestSealedWorkDocumentationByOrderId.TryGetValue(order.Id, out var sealedWorkDocumentationPdf);

            var coordinatorPayload = coordinatorPayloadByOrderId.GetValueOrDefault(order.Id)
                ?? OrdersV2PayloadRules.ParsePayload(coordinatorEntry?.PayloadJson);
            var technicalPayload = technicalPayloadByOrderId.GetValueOrDefault(order.Id)
                ?? OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
            var orderCreatedPayload = OrdersV2PayloadRules.ParsePayload(orderCreatedEntry?.PayloadJson);
            var hasDelegation = assignmentByOrderId.ContainsKey(order.Id);
            var specialistDataComplete = OrdersV2PayloadRules.HasCompleteTechnicalData(technicalPayload, OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields);
            var coordinatorDataComplete = OrdersV2PayloadRules.HasCompleteCoordinatorData(coordinatorPayload, hasDelegation);
            var estimatedAmount = OrdersV2PayloadRules.ReadPayloadString(coordinatorPayload, "estimatedAmount");
            var warehouseObjectsRequired = OrdersV2PayloadRules.ReadPayloadBool(technicalPayload, "warehouseTransportRequired");
            var warehousemanId = OrdersV2PayloadRules.ReadPayloadGuid(technicalPayload, "warehousemanId");
            var foremanWorkerId = OrdersV2PayloadRules.ReadPayloadGuid(coordinatorPayload, "foremanWorkerId");
            var warehouseObjectsSatisfied = !warehouseObjectsRequired || warehouseObjectCountByOrderId.GetValueOrDefault(order.Id) > 0;
            var coordinatorStage2 = CoordinatorStage2ProgressCalculator.Compute(
                specialistDataComplete,
                warehouseObjectsRequired,
                warehouseObjectsSatisfied,
                hasDelegation,
                coordinatorDataComplete,
                hasDelegation && string.Equals(assignmentByOrderId.GetValueOrDefault(order.Id), OrderCrewStatusMapper.ToWire(OrderCrewStatus.Completed), StringComparison.Ordinal));
            var modernizationProtocolApproved = approvedProtocolOrderIds.Contains(order.Id);
            var sealedWorkDocumentationCreated = sealedWorkDocumentationPdf is not null;
            var workDocumentationReadyForSealing = workDocumentationReadyForSealingByOrderId.GetValueOrDefault(order.Id);
            var actionRequired = OrdersV2WorkflowRules.ComputeRequiresAction(actor.RoleWire, order.BusinessStatus, assignmentByOrderId.GetValueOrDefault(order.Id));
            var awaitingExceptionDecision = order.ExceptionMode && !exceptionDecisionOrderIds.Contains(order.Id);
            var scopeIssueAwaitingDecision = scopeIssueReportedCounts.GetValueOrDefault(order.Id) > scopeIssueDecidedCounts.GetValueOrDefault(order.Id);
            var workflowState = OrderForemanWorkflowStateStore.ToState(workflowStateByOrderId[order.Id]);
            var foremanWorkflowStatus = OrderForemanWorkflowStatusProjection.ComputeVisibleStatus(
                order.BusinessStatus,
                workflowState,
                towarIssueOrderIds.Contains(order.Id),
                scopeIssueAwaitingDecision);
            var listKind = string.Equals(order.BusinessStatus, "Zamkniete", StringComparison.Ordinal)
                ? "archived"
                : "active";
            var requiresBeforeDecision = false;
            var latestBeforeDecisionPayload = OrdersV2PayloadRules.ParsePayload(beforeDecisionEntry?.PayloadJson);
            var beforePartnerConfirmationStatus = workflowState.BeforeApprovalState switch
            {
                ForemanApprovalState.Pending => "pending",
                ForemanApprovalState.Approved => "confirmed",
                ForemanApprovalState.Rejected => "rejected",
                _ => "not_sent",
            };
            var foremanContact = foremanWorkerId.HasValue
                && foremanContactsByScope.TryGetValue((order.ContractorAccountId, foremanWorkerId.Value), out var resolvedForeman)
                    ? BuildOperationalContact(resolvedForeman.FirstName, resolvedForeman.LastName, resolvedForeman.Phone)
                    : null;
            var warehousemanContact = warehousemanId.HasValue
                && warehousemanContactsByScope.TryGetValue((order.ClientAccountId, warehousemanId.Value), out var resolvedWarehouseman)
                    ? BuildOperationalContact(resolvedWarehouseman.FirstName, resolvedWarehouseman.LastName, resolvedWarehouseman.Phone)
                    : null;
            var createdBySpecialist = order.CreatedBySpecialistAccountId.HasValue
                && createdBySpecialistById.TryGetValue(order.CreatedBySpecialistAccountId.Value, out var specialistAccount)
                    ? OrderSpecialistAccountProjection.Build(specialistAccount)
                    : null;

            return new OrderListItemResponse(
                OrderId: order.Id,
                OrderNumber: order.OrderNumber,
                CreatedAt: order.CreatedAt.ToString("O"),
                AssignedAt: assignedAt?.ToString("O"),
                ExecutionDate: order.ExecutionDate.ToString("yyyy-MM-dd"),
                Location: OrdersV2PayloadRules.ResolveOrderLocation(order.Location, orderCreatedPayload),
                FormStage: order.FormStage,
                BusinessStatus: order.BusinessStatus,
                CreatedBySpecialist: createdBySpecialist,
                RequiresAction: actionRequired,
                MissingFieldsCount: OrdersV2WorkflowRules.GetMissingFieldsCount(order.BusinessStatus, order.FormStage),
                ExceptionMode: order.ExceptionMode,
                AwaitingExceptionDecision: awaitingExceptionDecision,
                SpecialistDataComplete: specialistDataComplete,
                CoordinatorDataComplete: coordinatorDataComplete,
                CoordinatorStage2State: coordinatorStage2.State.ToString(),
                EstimatedAmount: estimatedAmount,
                ModernizationProtocolApproved: modernizationProtocolApproved,
                SubcontractorAssigned: assignmentByOrderId.ContainsKey(order.Id),
                CrewStatus: assignmentByOrderId.GetValueOrDefault(order.Id),
                ForemanWorkflowStatus: foremanWorkflowStatus,
                BeforePartnerConfirmationStatus: beforePartnerConfirmationStatus,
                LatestBeforeDecisionNote: NormalizeOptionalString(OrdersV2PayloadRules.ReadPayloadString(latestBeforeDecisionPayload, "note")),
                LatestBeforeDecisionAt: beforeDecisionEntry?.OccurredAt.ToString("O"),
                LatestBeforeDecisionByRole: beforeDecisionEntry?.ActorRole,
                PartnerContact: BuildPartnerContact(partnerContact),
                ForemanContact: foremanContact,
                WarehousemanContact: warehousemanContact,
                WarehouseTransportRequired: warehouseObjectsRequired,
                ListKind: listKind,
                RequiresBeforeDecision: requiresBeforeDecision,
                WorkDocumentationReadyForSealing: workDocumentationReadyForSealing,
                SealedWorkDocumentationCreated: sealedWorkDocumentationCreated);
        }).ToList();

        if (requiresAction.HasValue)
            rows = rows.Where(x => x.RequiresAction == requiresAction.Value).ToList();

        return new OrdersUseCaseResult.Success(Results.Ok(rows));
    }

    private sealed record OrderListItemResponse(
        Guid OrderId,
        string OrderNumber,
        string CreatedAt,
        string? AssignedAt,
        string ExecutionDate,
        string Location,
        string FormStage,
        string BusinessStatus,
        OrderSpecialistAccountResponse? CreatedBySpecialist,
        bool RequiresAction,
        int MissingFieldsCount,
        bool ExceptionMode,
        bool AwaitingExceptionDecision,
        bool SpecialistDataComplete,
        bool CoordinatorDataComplete,
        string CoordinatorStage2State,
        string EstimatedAmount,
        bool ModernizationProtocolApproved,
        bool SubcontractorAssigned,
        string? CrewStatus,
        string ForemanWorkflowStatus,
        string BeforePartnerConfirmationStatus,
        string? LatestBeforeDecisionNote,
        string? LatestBeforeDecisionAt,
        string? LatestBeforeDecisionByRole,
        PartnerContactResponse? PartnerContact,
        OperationalContactResponse? ForemanContact,
        OperationalContactResponse? WarehousemanContact,
        bool WarehouseTransportRequired,
        string ListKind,
        bool RequiresBeforeDecision,
        bool WorkDocumentationReadyForSealing,
        bool SealedWorkDocumentationCreated);

    private sealed record PartnerContactResponse(
        string? FullName,
        string? Phone);

    private sealed record OperationalContactResponse(
        string? FullName,
        string? Phone);

    private static PartnerContactResponse? BuildPartnerContact(OrderV2PartnerContactEntity? partnerContact)
    {
        if (partnerContact is null)
            return null;

        var fullName = $"{partnerContact.FirstName} {partnerContact.LastName}".Trim();
        return new PartnerContactResponse(
            FullName: string.IsNullOrWhiteSpace(fullName) ? null : fullName,
            Phone: NormalizeOptionalString(partnerContact.Phone));
    }

    private static OperationalContactResponse BuildOperationalContact(string firstName, string lastName, string phone)
    {
        var fullName = $"{firstName} {lastName}".Trim();
        return new OperationalContactResponse(
            FullName: string.IsNullOrWhiteSpace(fullName) ? null : fullName,
            Phone: NormalizeOptionalString(phone));
    }

    private static string? NormalizeOptionalString(string value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
