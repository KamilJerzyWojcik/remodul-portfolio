using Microsoft.EntityFrameworkCore;
using Remodul.Iam.Application.Ports;
using Remodul.Orders.Application.ReadModels;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using static Remodul.Orders.Infrastructure.Persistence.PlanningCalendarPayloadReader;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class CoordinatorBoardRowsReader(
    DbContext db,
    IIamAccountReadPort iamAccountReadPort,
    OrderWorkDocumentationSnapshotService workDocumentationSnapshotService,
    ModernizationProtocolStateReader modernizationProtocolStateReader)
{
    private readonly DbContext _db = db;
    private readonly IIamAccountReadPort _iamAccountReadPort = iamAccountReadPort;
    private readonly OrderWorkDocumentationSnapshotService _workDocumentationSnapshotService = workDocumentationSnapshotService;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;

    public async Task<List<object>> GetRows(
        IQueryable<OrderV2OrderEntity> query,
        DateOnly today,
        CancellationToken ct)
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

        var historyEntries = await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x =>
                orderIdSet.Contains(x.OrderId)
                && (
                    x.EventType == "TechnicalDataUpdated"
                    || x.EventType == "CoordinatorDataCollectionUpdated"
                    || x.EventType == "OrderCreated"
                    || x.EventType == "CrewCompletedBySubcontractor"
                    || x.EventType == "GeneratedWorkDocumentationPdfUpdated"
                    || x.EventType == "WorkDocumentationApproved"
                    || x.EventType == OrdersHistoryEventTypeMapper.ToWire(OrdersHistoryEventType.WorkDocumentationSealed)))
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .ToListAsync(ct);

        var technicalByOrderId = historyEntries
            .Where(x => x.EventType == "TechnicalDataUpdated")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var coordinatorByOrderId = historyEntries
            .Where(x => x.EventType == "CoordinatorDataCollectionUpdated")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.ToList());
        var createdByOrderId = historyEntries
            .Where(x => x.EventType == "OrderCreated")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var generatedWorkDocumentationByOrderId = historyEntries
            .Where(x => x.EventType == "GeneratedWorkDocumentationPdfUpdated")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => OrdersGeneratedWorkDocumentationPdfPayloads.Parse(x.FirstOrDefault()?.PayloadJson));
        var approvalByOrderId = historyEntries
            .Where(x => x.EventType == "WorkDocumentationApproved")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => OrdersWorkDocumentationApprovalPayloads.Parse(x.FirstOrDefault()?.PayloadJson));
        var sealedWorkDocumentationByOrderId = historyEntries
            .Where(x => x.EventType == OrdersHistoryEventTypeMapper.ToWire(OrdersHistoryEventType.WorkDocumentationSealed))
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => OrdersSealedWorkDocumentationPdfPayloads.Parse(x.FirstOrDefault()?.PayloadJson));
        var subcontractorCompletionByOrderId = historyEntries
            .Where(x => x.EventType == "CrewCompletedBySubcontractor")
            .GroupBy(x => x.OrderId)
            .ToDictionary(x => x.Key, x => x.FirstOrDefault());
        var workDocumentationReadyForSealingByOrderId = new Dictionary<Guid, bool>();
        foreach (var order in orders)
        {
            generatedWorkDocumentationByOrderId.TryGetValue(order.Id, out var generatedWorkDocumentationPdf);
            approvalByOrderId.TryGetValue(order.Id, out var approval);
            sealedWorkDocumentationByOrderId.TryGetValue(order.Id, out var sealedWorkDocumentationPdf);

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

        var subcontractorIds = assignmentByOrderId.Values
            .Select(x => x.SubcontractorId)
            .Distinct()
            .ToList();
        var subcontractorNamesById = subcontractorIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await _db.Set<OrderV2SubcontractorEntity>()
                .AsNoTracking()
                .Where(x => subcontractorIds.Contains(x.Id))
                .ToDictionaryAsync(x => x.Id, x => $"{x.LastName} {x.FirstName}".Trim(), ct);

        var workerIds = coordinatorByOrderId.Values
            .SelectMany(entries => entries)
            .SelectMany(entry =>
            {
                var payload = ParsePayload(entry.PayloadJson);
                var ids = ReadPayloadGuidList(payload, "workerIds");
                var foremanId = ReadPayloadGuid(payload, "foremanWorkerId");
                if (foremanId.HasValue)
                    ids.Add(foremanId.Value);
                return ids;
            })
            .Concat(subcontractorCompletionByOrderId.Values.SelectMany(entry =>
            {
                var payload = ParsePayload(entry?.PayloadJson);
                var ids = ReadPayloadGuidList(payload, "workerIds");
                var foremanId = ReadPayloadGuid(payload, "foremanWorkerId");
                if (foremanId.HasValue)
                    ids.Add(foremanId.Value);
                return ids;
            }))
            .Distinct()
            .ToList();
        var workerNamesById = workerIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await _db.Set<OrderV2WorkerEntity>()
                .AsNoTracking()
                .Where(x => workerIds.Contains(x.Id))
                .ToDictionaryAsync(x => x.Id, x => $"{x.FirstName} {x.LastName}".Trim(), ct);

        var sourceRows = orders.Select(order =>
        {
            technicalByOrderId.TryGetValue(order.Id, out var technicalEntry);
            coordinatorByOrderId.TryGetValue(order.Id, out var coordinatorEntries);
            createdByOrderId.TryGetValue(order.Id, out var createdEntry);
            subcontractorCompletionByOrderId.TryGetValue(order.Id, out var completionEntry);
            assignmentByOrderId.TryGetValue(order.Id, out var assignment);

            var technicalPayload = ParsePayload(technicalEntry?.PayloadJson);
            var createdPayload = ParsePayload(createdEntry?.PayloadJson);
            var completionPayload = ParsePayload(completionEntry?.PayloadJson);
            var specialistDataComplete = OrdersV2PayloadRules.HasCompleteTechnicalData(
                technicalPayload,
                OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields);
            var estimatedAmount = ResolveLatestCoordinatorEstimatedAmount(coordinatorEntries);
            var warehouseObjectsRequired = OrdersV2PayloadRules.ReadPayloadBool(technicalPayload, "warehouseTransportRequired");
            var warehouseObjectsSatisfied = !warehouseObjectsRequired || warehouseObjectCountByOrderId.GetValueOrDefault(order.Id) > 0;
            var coordinatorInputsSatisfied = assignment is not null
                ? !string.IsNullOrWhiteSpace(estimatedAmount)
                : HasOwnCrewReady(coordinatorEntries);
            var subcontractorCrewSatisfied = assignment is not null
                ? string.Equals(assignment.CrewStatus, OrderCrewStatusMapper.ToWire(OrderCrewStatus.Completed), StringComparison.Ordinal)
                : false;
            var modernizationProtocolApproved = approvedProtocolOrderIds.Contains(order.Id);
            var workDocumentationReadyForSealing = workDocumentationReadyForSealingByOrderId.GetValueOrDefault(order.Id);
            var sealedWorkDocumentationCreated = sealedWorkDocumentationByOrderId.ContainsKey(order.Id)
                && sealedWorkDocumentationByOrderId[order.Id] is not null;

            var specialistId = ReadPayloadGuid(createdPayload, "specialistAccountId");
            var specialistLabel = specialistId.HasValue && specialistNamesById.TryGetValue(specialistId.Value, out var specialistName)
                ? specialistName
                : string.Empty;
            var partnerLabel = partnerNamesById.TryGetValue(order.PartnerId, out var partnerName)
                ? partnerName
                : string.Empty;
            var locationLabel = OrdersV2PayloadRules.ResolveOrderLocation(order.Location, createdPayload);
            var subcontractorLabel = assignment is not null && subcontractorNamesById.TryGetValue(assignment.SubcontractorId, out var resolvedSubcontractorName)
                ? resolvedSubcontractorName
                : null;

            var latestCoordinatorPayload = coordinatorEntries is { Count: > 0 }
                ? ParsePayload(coordinatorEntries[0].PayloadJson)
                : null;
            var foremanWorkerId = ReadPayloadGuid(latestCoordinatorPayload, "foremanWorkerId");
            if (!foremanWorkerId.HasValue)
                foremanWorkerId = ReadPayloadGuid(completionPayload, "foremanWorkerId");

            var foremanLabel = ResolveForemanLabel(
                foremanWorkerId,
                latestCoordinatorPayload,
                completionPayload,
                workerNamesById);

            var lanePrimaryLabel = !string.IsNullOrWhiteSpace(foremanLabel)
                ? foremanLabel
                : "Nieprzypisane";
            var laneSecondaryLabel = !string.IsNullOrWhiteSpace(foremanLabel)
                ? (!string.IsNullOrWhiteSpace(subcontractorLabel) ? subcontractorLabel : "Wlasna ekipa")
                : (!string.IsNullOrWhiteSpace(subcontractorLabel) ? subcontractorLabel : "Bez obsady");

            return new OrderCoordinatorPlannerSourceRow(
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
                DelegationActive: assignment is not null,
                SubcontractorCrewSatisfied: subcontractorCrewSatisfied,
                ForemanWorkerId: foremanWorkerId?.ToString(),
                LaneId: foremanWorkerId?.ToString() ?? "Brak przypisania",
                LanePrimaryLabel: lanePrimaryLabel,
                LaneSecondaryLabel: laneSecondaryLabel,
                ForemanLabel: foremanLabel,
                SubcontractorLabel: subcontractorLabel,
                CrewStatus: assignment?.CrewStatus);
        }).ToList();

        var mappedRows = OrdersQueryReadModelFacade.MapCoordinatorPlannerItems(sourceRows, today);
        return mappedRows.Select(row => (object)new
        {
            row.OrderId,
            row.OrderNumber,
            row.ExecutionDate,
            row.LocationLabel,
            row.TimeWindowLabel,
            row.PlannerBadge,
            row.PlannerHint,
            row.IsToday,
            row.LaneKind,
            row.LaneId,
            row.LanePrimaryLabel,
            row.LaneSecondaryLabel,
            row.ForemanLabel,
            row.SubcontractorLabel,
            row.SubcontractorAssigned,
            row.CrewStatus,
        }).ToList();
    }
}
