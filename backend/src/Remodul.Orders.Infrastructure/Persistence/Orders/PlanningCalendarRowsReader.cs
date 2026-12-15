using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.ReadModels;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using static Remodul.Orders.Infrastructure.Persistence.PlanningCalendarPayloadReader;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class PlanningCalendarRowsReader(
    DbContext db,
    IIamAccountReadPort iamAccountReadPort,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private readonly DbContext _db = db;
    private readonly IIamAccountReadPort _iamAccountReadPort = iamAccountReadPort;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<List<object>> GetRows(IQueryable<OrderV2OrderEntity> query, CancellationToken ct)
    {
        var orders = await query
            .OrderBy(x => x.ExecutionDate)
            .ThenBy(x => x.OrderNumber)
            .ToListAsync(ct);

        if (orders.Count == 0)
            return [];

        var orderIds = orders.Select(x => x.Id).ToList();
        var orderIdSet = orderIds.ToHashSet();
        var approvedProtocolOrderIds = await _modernizationProtocolStateReader.ReadApprovedByOrderIds(orderIds, ct);
        var assignmentByOrderId = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId))
            .ToDictionaryAsync(x => x.OrderId, ct);
        var warehouseObjectCountByOrderId = await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.TransportToWarehouse)
            .GroupBy(x => x.OrderId)
            .Select(group => new { OrderId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(x => x.OrderId, x => x.Count, ct);

        var technicalEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.EventType == "TechnicalDataUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var coordinatorEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.EventType == "CoordinatorDataCollectionUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var createdEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.EventType == "OrderCreated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var generatedWorkDocumentationEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.EventType == "GeneratedWorkDocumentationPdfUpdated")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var approvalEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.EventType == "WorkDocumentationApproved")
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);
        var sealedWorkDocumentationEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => orderIdSet.Contains(x.OrderId) && x.EventType == OrdersHistoryEventTypeMapper.ToWire(OrdersHistoryEventType.WorkDocumentationSealed))
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var latestTechnicalByOrderId = technicalEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var coordinatorEntriesByOrderId = coordinatorEntries
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.ToList());
        var createdByOrderId = createdEntries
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

        var partnerIds = orders.Select(o => o.PartnerId).Distinct().ToList();
        var partnerNamesById = await _iamAccountReadPort.GetCompanyNamesByIds(partnerIds, ct);
        var specialistIds = createdByOrderId.Values
            .Select(entry => ReadPayloadGuid(ParsePayload(entry?.PayloadJson), "specialistAccountId"))
            .Where(value => value.HasValue)
            .Select(value => value!.Value)
            .Distinct()
            .ToList();
        var specialistNamesById = specialistIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await _iamAccountReadPort.GetCompanyNamesByIds(specialistIds, ct);

        var sourceRows = orders.Select(order =>
        {
            latestTechnicalByOrderId.TryGetValue(order.Id, out var technicalEntry);
            createdByOrderId.TryGetValue(order.Id, out var createdEntry);
            assignmentByOrderId.TryGetValue(order.Id, out var assignment);
            coordinatorEntriesByOrderId.TryGetValue(order.Id, out var coordinatorEntryHistory);

            var technicalPayload = ParsePayload(technicalEntry?.PayloadJson);
            var createdPayload = ParsePayload(createdEntry?.PayloadJson);
            var specialistDataComplete = OrdersV2PayloadRules.HasCompleteTechnicalData(
                technicalPayload,
                OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields);
            var estimatedAmount = ResolveLatestCoordinatorEstimatedAmount(coordinatorEntryHistory);
            var subcontractorAssigned = assignment is not null;
            var warehouseObjectsRequired = OrdersV2PayloadRules.ReadPayloadBool(technicalPayload, "warehouseTransportRequired");
            var warehouseObjectsSatisfied = !warehouseObjectsRequired || warehouseObjectCountByOrderId.GetValueOrDefault(order.Id) > 0;
            var ownCrewReady = HasOwnCrewReady(coordinatorEntryHistory);
            var coordinatorInputsSatisfied = subcontractorAssigned
                ? !string.IsNullOrWhiteSpace(estimatedAmount)
                : ownCrewReady;
            var subcontractorCrewSatisfied = subcontractorAssigned
                ? string.Equals(assignment!.CrewStatus, OrderCrewStatusMapper.ToWire(OrderCrewStatus.Completed), StringComparison.Ordinal)
                : false;
            var modernizationProtocolApproved = approvedProtocolOrderIds.Contains(order.Id);
            var workDocumentationReadyForSealing = workDocumentationReadyForSealingByOrderId.GetValueOrDefault(order.Id);
            var sealedWorkDocumentationCreated = latestSealedWorkDocumentationByOrderId.ContainsKey(order.Id)
                && latestSealedWorkDocumentationByOrderId[order.Id] is not null;

            var specialistId = ReadPayloadGuid(createdPayload, "specialistAccountId");
            var specialistLabel = specialistId.HasValue && specialistNamesById.TryGetValue(specialistId.Value, out var specialistName)
                ? specialistName
                : string.Empty;
            var partnerLabel = partnerNamesById.TryGetValue(order.PartnerId, out var partnerName)
                ? partnerName
                : string.Empty;
            var locationLabel = OrdersV2PayloadRules.ResolveOrderLocation(order.Location, createdPayload);

            return new OrderPlanningCalendarSourceRow(
                OrderId: order.Id,
                OrderNumber: order.OrderNumber,
                ExecutionDate: order.ExecutionDate.ToString("yyyy-MM-dd"),
                LocationLabel: locationLabel,
                SpecialistLabel: specialistLabel,
                PartnerLabel: partnerLabel,
                BusinessStatus: order.BusinessStatus,
                SpecialistDataComplete: specialistDataComplete,
                EstimatedAmount: estimatedAmount,
                ModernizationProtocolApproved: modernizationProtocolApproved,
                WorkDocumentationReadyForSealing: workDocumentationReadyForSealing,
                SealedWorkDocumentationCreated: sealedWorkDocumentationCreated,
                WarehouseObjectsRequired: warehouseObjectsRequired,
                WarehouseObjectsSatisfied: warehouseObjectsSatisfied,
                CoordinatorInputsSatisfied: coordinatorInputsSatisfied,
                DelegationActive: subcontractorAssigned,
                SubcontractorCrewSatisfied: subcontractorCrewSatisfied);
        }).ToList();

        var mappedRows = OrdersQueryReadModelFacade.MapPlanningCalendarItems(sourceRows);
        return mappedRows.Select(row => (object)new
        {
            row.OrderId,
            row.OrderNumber,
            row.ExecutionDate,
            row.LocationLabel,
            row.SpecialistLabel,
            row.PartnerLabel,
            row.BusinessStatus,
            row.CalendarCompletenessStatus,
            row.EstimateProvided,
            row.SubcontractorAssigned,
            row.CrewReady,
            row.ModernizationProtocolApproved,
        }).ToList();
    }
}
