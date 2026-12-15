using System.Text.Json.Nodes;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Domain.Workflow;

namespace Remodul.Orders.Application.UseCases.StageData;

public sealed class OrderStageDataUpdateUseCase(
    IOrderStageDataCommandStore store,
    IOrderStageDataNotificationPort notificationPort,
    IOrderDetailsReadPort orderDetailsReadPort)
{
    private readonly IOrderStageDataCommandStore _store = store;
    private readonly IOrderStageDataNotificationPort _notificationPort = notificationPort;
    private readonly IOrderDetailsReadPort _orderDetailsReadPort = orderDetailsReadPort;

    public async Task<OrdersUseCaseResult> UpdateStageData(
        Guid orderId,
        string stage,
        JsonObject payload,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _store.LoadOrder(orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _store.IsOrderInActorScope(actor, order.OrderId, ct))
            return TenantScopeViolation(actor, "orders", "update-stage-data");

        var normalizedStage = OrdersWorkflowRules.NormalizeFormStage(stage);
        if (normalizedStage is null)
            return BadRequest("VALIDATION_REQUIRED_FIELD", ("stage", "Unsupported stage."));

        var permissionError = ValidatePermission(normalizedStage, actor);
        if (permissionError is not null)
            return permissionError;

        var stageValidationErrors = OrderStageDataValidationPolicy.ValidateStagePayload(normalizedStage, payload);
        if (stageValidationErrors.Count > 0)
            return BadRequest("VALIDATION_REQUIRED_FIELD", stageValidationErrors.ToArray());

        var notificationIntents = new List<OrderStageDataNotificationIntent>();

        if (normalizedStage == "Inicjalizacja")
            _store.UpdateOrderLocation(order.OrderId, OrderStageDataPayloadRules.GetString(payload, "location"));

        if (normalizedStage == "ZbieranieInformacji" && actor.Role == OrdersRole.Specjalista)
        {
            var result = await UpdateSpecialistData(order, payload, actor, notificationIntents, ct);
            if (result is not null)
                return result;
        }

        if (normalizedStage == "ZbieranieInformacji" && actor.Role == OrdersRole.Koordynator)
        {
            var result = await UpdateCoordinatorCollectionData(order, payload, actor, notificationIntents, ct);
            if (result is not null)
                return result;
        }

        if (normalizedStage is "Inicjalizacja" or "WRealizacji" or "WystawianieFaktury")
        {
            var requiredErrors = OrderStageDataValidationPolicy.ValidateRequiredFields(normalizedStage, payload);
            if (requiredErrors.Count > 0)
                return BadRequest("VALIDATION_REQUIRED_FIELD", requiredErrors.ToArray());
        }

        if (normalizedStage == "WRealizacji")
        {
            var result = await UpdateSettlementData(order, payload, actor, notificationIntents, ct);
            if (result is not null)
                return result;
        }

        if (normalizedStage == "WystawianieFaktury")
        {
            _store.AppendHistory(order.OrderId, actor, OrderStageDataHistoryEventKind.InvoiceStageUpdated, new
            {
                invoiceIssued = OrderStageDataPayloadRules.GetOptionalString(payload, "invoiceIssued"),
            });
        }

        _store.UpdateOrderFormStage(order.OrderId, normalizedStage, DateTimeOffset.UtcNow);
        await _store.SaveChanges(ct);

        foreach (var intent in notificationIntents)
            await _notificationPort.Notify(intent, ct);

        return await _orderDetailsReadPort.GetOrder(orderId, actor, ct);
    }

    private async Task<OrdersUseCaseResult?> UpdateSpecialistData(
        OrderStageDataOrder order,
        JsonObject payload,
        OrdersActorContext actor,
        List<OrderStageDataNotificationIntent> notificationIntents,
        CancellationToken ct)
    {
        var latestTechnicalEntry = await _store.GetLatestHistoryEntry(order.OrderId, OrderStageDataHistoryEventKind.TechnicalDataUpdated, ct);
        var latestTechnicalPayload = OrderStageDataPayloadRules.ParsePayload(latestTechnicalEntry?.PayloadJson);
        var previousWarehouseTransportRequired = OrderStageDataPayloadRules.ReadPayloadBool(latestTechnicalPayload, "warehouseTransportRequired");
        var previousWarehousemanId = OrderStageDataPayloadRules.ReadPayloadGuid(latestTechnicalPayload, "warehousemanId");

        var activityDescription = OrderStageDataPayloadRules.GetString(payload, "activityDescription");
        var keysLocation = OrderStageDataPayloadRules.GetString(payload, "keysLocation");
        var oldTechnologyPdf = ResolveTechnicalPdfValue(payload, latestTechnicalPayload, "oldTechnologyPdf");
        var newTechnologyPdf = ResolveTechnicalPdfValue(payload, latestTechnicalPayload, "newTechnologyPdf");
        var oldTechnologyPdfFileName = OrderStageDataPayloadRules.ResolveTechnicalPdfFileName(latestTechnicalPayload, "oldTechnologyPdf", oldTechnologyPdf);
        var newTechnologyPdfFileName = OrderStageDataPayloadRules.ResolveTechnicalPdfFileName(latestTechnicalPayload, "newTechnologyPdf", newTechnologyPdf);
        var aggregatesLocationAttachmentStoredPath = ResolveTechnicalAttachmentValue(payload, latestTechnicalPayload, "aggregatesLocationAttachmentStoredPath");
        var aggregatesLocationAttachmentFileName = ResolveTechnicalAttachmentValue(payload, latestTechnicalPayload, "aggregatesLocationAttachmentFileName");
        var aggregatesLocationAttachmentContentType = ResolveTechnicalAttachmentValue(payload, latestTechnicalPayload, "aggregatesLocationAttachmentContentType");
        var additionalTechnicalAttachments = latestTechnicalPayload?["additionalTechnicalAttachments"]?.DeepClone() as JsonArray ?? [];
        var workGuidelines = OrderStageDataPayloadRules.GetString(payload, "workGuidelines");
        var copperInstallationScope = OrderStageDataPayloadRules.GetString(payload, "copperInstallationScope");
        var aggregatesLocation = OrderStageDataPayloadRules.GetString(payload, "aggregatesLocation");
        var crewWorkLimitations = OrderStageDataPayloadRules.GetString(payload, "crewWorkLimitations");
        var itemsToTake = OrderStageDataPayloadRules.GetString(payload, "itemsToTake");
        var warehouseTransportRequired = payload["warehouseTransportRequired"] is JsonValue warehouseTransportNode
            && warehouseTransportNode.TryGetValue<bool>(out var warehouseTransportFlag)
            && warehouseTransportFlag;
        var itemsToWarehouse = warehouseTransportRequired ? OrderStageDataPayloadRules.GetString(payload, "itemsToWarehouse") : string.Empty;
        var requestedObjectsNormalization = OrderWarehouseDeliveryObjectQuantityNormalizer.NormalizeRequestedObjects(
            warehouseTransportRequired
                ? OrderStageDataPayloadRules.GetWarehouseRequestedObjectInputs(payload, "warehouseRequestedObjects")
                : []);
        if (requestedObjectsNormalization.Errors.Count > 0)
            return BadRequest("VALIDATION_REQUIRED_FIELD", requestedObjectsNormalization.Errors.ToArray());

        var warehouseRequestedObjects = requestedObjectsNormalization.Items;
        var warehousemanIdRaw = warehouseTransportRequired ? OrderStageDataPayloadRules.GetOptionalString(payload, "warehousemanId") : null;
        Guid? warehousemanId = null;
        var warehousemanName = string.Empty;
        if (warehouseTransportRequired && OrderStageDataPayloadRules.HasMeaningfulText(warehousemanIdRaw))
        {
            if (!Guid.TryParse(warehousemanIdRaw, out var parsedWarehousemanId))
                return BadRequest("VALIDATION_REQUIRED_FIELD", ("warehousemanId", "Invalid value."));

            var warehouseman = await _store.FindWarehouseman(actor.TenantAccountId, parsedWarehousemanId, ct);
            if (warehouseman is null)
                return BadRequest("VALIDATION_REQUIRED_FIELD", ("warehousemanId", "Invalid value."));

            warehousemanId = warehouseman.AccountId;
            warehousemanName = warehouseman.DisplayName;
        }

        var additionalInformation = OrderStageDataPayloadRules.GetString(payload, "additionalInformation");
        var warehouseDeliveryObjectsCleared = false;
        if (!warehouseTransportRequired)
            warehouseDeliveryObjectsCleared = await _store.ClearWarehouseDeliveryObjects(order.OrderId, order.ContractorAccountId, ct);

        var technicalHistoryId = _store.AppendHistory(order.OrderId, actor, OrderStageDataHistoryEventKind.TechnicalDataUpdated, new
        {
            activityDescription,
            keysLocation,
            oldTechnologyPdf,
            oldTechnologyPdfFileName,
            newTechnologyPdf,
            newTechnologyPdfFileName,
            workGuidelines,
            copperInstallationScope,
            aggregatesLocation,
            aggregatesLocationAttachmentStoredPath,
            aggregatesLocationAttachmentFileName,
            aggregatesLocationAttachmentContentType,
            crewWorkLimitations,
            itemsToTake,
            warehouseTransportRequired,
            itemsToWarehouse,
            warehousemanId,
            warehousemanName,
            warehouseRequestedObjects = warehouseRequestedObjects
                .Select(item => new { name = item.Name, quantity = item.Quantity, transportToWarehouse = item.TransportToWarehouse })
                .ToArray(),
            additionalTechnicalAttachments,
            additionalInformation,
            warehouseDeliveryObjectsCleared,
        });

        var notificationIntent = OrderStageDataNotificationIntentPolicy.CreateWarehousemanAssignmentIntent(
            order.OrderId,
            previousWarehouseTransportRequired,
            previousWarehousemanId,
            warehouseTransportRequired,
            warehousemanId,
            technicalHistoryId);
        if (notificationIntent is not null)
            notificationIntents.Add(notificationIntent);

        var hasCompleteTechnicalData = OrderStageTechnicalDataCompletenessPolicy.IsComplete(
            new OrderStageTechnicalDataSnapshot(
                activityDescription,
                keysLocation,
                oldTechnologyPdf,
                newTechnologyPdf,
                workGuidelines,
                copperInstallationScope,
                crewWorkLimitations,
                warehouseTransportRequired,
                warehousemanId));

        if (hasCompleteTechnicalData && order.BusinessStatus is "DoUzupelnienia" or "Kara72h" or "Draft")
            _store.UpdateOrderBusinessStatus(order.OrderId, "Gotowe72h");
        else if (!hasCompleteTechnicalData && order.BusinessStatus == "Gotowe72h")
            _store.UpdateOrderBusinessStatus(order.OrderId, "DoUzupelnienia");

        return null;
    }

    private static string ResolveTechnicalPdfValue(JsonObject payload, JsonObject? latestTechnicalPayload, string field)
        => OrderStageDataPayloadRules.GetOptionalString(payload, field)
            ?? OrderStageDataPayloadRules.ReadPayloadString(latestTechnicalPayload, field);

    private static string ResolveTechnicalAttachmentValue(JsonObject payload, JsonObject? latestTechnicalPayload, string field)
        => OrderStageDataPayloadRules.GetOptionalString(payload, field)
            ?? OrderStageDataPayloadRules.ReadPayloadString(latestTechnicalPayload, field);

    private async Task<OrdersUseCaseResult?> UpdateCoordinatorCollectionData(
        OrderStageDataOrder order,
        JsonObject payload,
        OrdersActorContext actor,
        List<OrderStageDataNotificationIntent> notificationIntents,
        CancellationToken ct)
    {
        var assignment = await _store.FindSubcontractorAssignment(order.OrderId, order.ContractorAccountId, ct);
        var hasDelegation = assignment is not null;
        var foreman = OrderStageDataPayloadRules.GetOptionalString(payload, "foreman");
        var workers = OrderStageDataPayloadRules.GetOptionalString(payload, "workers");
        var estimatedAmount = OrderStageDataPayloadRules.GetOptionalString(payload, "estimatedAmount");
        var collectGasForCro = payload["collectGasForCro"] is JsonValue collectGasNode
            && collectGasNode.TryGetValue<bool>(out var collectGasFlag)
            && collectGasFlag;
        var foremanWorkerIdRaw = OrderStageDataPayloadRules.GetOptionalString(payload, "foremanWorkerId");
        var workerIdsRaw = OrderStageDataPayloadRules.GetStringArray(payload, "workerIds");
        var hasStructuredCrewFields = !string.IsNullOrWhiteSpace(foremanWorkerIdRaw) || workerIdsRaw.Count > 0;
        var subcontractorIdRaw = OrderStageDataPayloadRules.GetOptionalString(payload, "subcontractorId");
        var hasCoordinatorCrewAssignmentFields =
            hasStructuredCrewFields
            || !string.IsNullOrWhiteSpace(foreman)
            || !string.IsNullOrWhiteSpace(workers)
            || !string.IsNullOrWhiteSpace(subcontractorIdRaw);

        var subcontractorResult = await ResolveSubcontractor(actor, subcontractorIdRaw, ct);
        if (subcontractorResult.Error is not null)
            return subcontractorResult.Error;

        if (hasDelegation && (!string.IsNullOrWhiteSpace(foreman) || !string.IsNullOrWhiteSpace(workers) || hasStructuredCrewFields))
            return Conflict("VALIDATION_SETTLEMENT_CREW_LOCKED");

        var crew = await ResolveCrew(
            order,
            actor,
            foreman,
            workers,
            foremanWorkerIdRaw,
            workerIdsRaw,
            shouldResolve: !hasDelegation && hasCoordinatorCrewAssignmentFields,
            ct);
        if (crew.Error is not null)
            return crew.Error;

        var coordinatorHistoryId = _store.AppendHistory(order.OrderId, actor, OrderStageDataHistoryEventKind.CoordinatorDataCollectionUpdated, new
        {
            subcontractorId = subcontractorResult.SubcontractorId ?? assignment?.SubcontractorId,
            delegated = hasDelegation,
            estimatedAmount,
            collectGasForCro,
            foreman = crew.ResolvedForeman,
            workers = crew.ResolvedWorkers,
            foremanWorkerId = crew.ForemanWorkerId,
            workerIds = crew.WorkerIds,
        });

        if (crew.ForemanChangedAfterExecution)
            notificationIntents.Add(OrderStageDataNotificationIntentPolicy.CreateForemanNewOrderIntent(order.OrderId, coordinatorHistoryId));

        return null;
    }

    private async Task<OrdersUseCaseResult?> UpdateSettlementData(
        OrderStageDataOrder order,
        JsonObject payload,
        OrdersActorContext actor,
        List<OrderStageDataNotificationIntent> notificationIntents,
        CancellationToken ct)
    {
        var assignment = await _store.FindSubcontractorAssignment(order.OrderId, order.ContractorAccountId, ct);
        var hasDelegation = assignment is not null;
        var latestSettlementEntry = await _store.GetLatestHistoryEntry(order.OrderId, OrderStageDataHistoryEventKind.SettlementSummaryUpdated, ct);
        var latestSettlementPayload = OrderStageDataPayloadRules.ParsePayload(latestSettlementEntry?.PayloadJson);
        var foreman = OrderStageDataPayloadRules.GetOptionalString(payload, "foreman");
        var workers = OrderStageDataPayloadRules.GetOptionalString(payload, "workers");
        var foremanWorkerIdRaw = OrderStageDataPayloadRules.GetOptionalString(payload, "foremanWorkerId");
        var workerIdsRaw = OrderStageDataPayloadRules.GetStringArray(payload, "workerIds");
        var hasStructuredCrewFields = !string.IsNullOrWhiteSpace(foremanWorkerIdRaw) || workerIdsRaw.Count > 0;

        if (hasDelegation && (!string.IsNullOrWhiteSpace(foreman) || !string.IsNullOrWhiteSpace(workers) || hasStructuredCrewFields))
            return Conflict("VALIDATION_SETTLEMENT_CREW_LOCKED");

        var crew = await ResolveCrew(
            order,
            actor,
            foreman,
            workers,
            foremanWorkerIdRaw,
            workerIdsRaw,
            shouldResolve: !hasDelegation,
            ct);
        if (crew.Error is not null)
            return crew.Error;

        var settlementHistoryId = _store.AppendHistory(
            order.OrderId,
            actor,
            OrderStageDataHistoryEventKind.SettlementSummaryUpdated,
            OrderStageDataPayloadRules.BuildSettlementSummaryPayload(
                latestSettlementPayload,
                demolitionAmount: OrderStageDataPayloadRules.GetOptionalString(payload, "demolitionAmount"),
                workDocumentationPdf: OrderStageDataPayloadRules.GetOptionalString(payload, "workDocumentationPdf"),
                invoiceIssued: OrderStageDataPayloadRules.GetOptionalString(payload, "invoiceIssued"),
                foreman: crew.ResolvedForeman,
                workers: crew.ResolvedWorkers,
                foremanWorkerId: crew.ForemanWorkerId?.ToString(),
                workerIds: crew.WorkerIds,
                subcontractorId: OrderStageDataPayloadRules.GetOptionalString(payload, "subcontractorId")));

        if (crew.ForemanChangedAfterExecution)
            notificationIntents.Add(OrderStageDataNotificationIntentPolicy.CreateForemanNewOrderIntent(order.OrderId, settlementHistoryId));

        return null;
    }

    private async Task<CrewResolution> ResolveCrew(
        OrderStageDataOrder order,
        OrdersActorContext actor,
        string? foreman,
        string? workers,
        string? foremanWorkerIdRaw,
        List<string> workerIdsRaw,
        bool shouldResolve,
        CancellationToken ct)
    {
        if (!shouldResolve)
            return CrewResolution.Success(null, [], foreman, workers, ForemanChangedAfterExecution: false);

        if (string.IsNullOrWhiteSpace(foremanWorkerIdRaw))
            return CrewResolution.Failure(BadRequest("VALIDATION_REQUIRED_FIELD", ("foremanWorkerId", "Required.")));

        if (workerIdsRaw.Count == 0)
            return CrewResolution.Failure(BadRequest("VALIDATION_REQUIRED_FIELD", ("workerIds", "At least one worker is required.")));

        if (!Guid.TryParse(foremanWorkerIdRaw, out var parsedForemanWorkerId))
            return CrewResolution.Failure(BadRequest("VALIDATION_CREW_REQUIRED", ("foremanWorkerId", "Invalid value.")));

        var parsedWorkerIds = new List<Guid>();
        foreach (var workerIdRaw in workerIdsRaw)
        {
            if (!Guid.TryParse(workerIdRaw, out var parsedWorkerId))
                return CrewResolution.Failure(BadRequest("VALIDATION_CREW_REQUIRED", ("workerIds", "Invalid value.")));

            parsedWorkerIds.Add(parsedWorkerId);
        }

        var workerIds = parsedWorkerIds.Distinct().ToList();
        if (!workerIds.Contains(parsedForemanWorkerId))
            return CrewResolution.Failure(BadRequest("VALIDATION_CREW_REQUIRED", ("foremanWorkerId", "Foreman must be part of selected workers.")));

        var validWorkers = await _store.FindActiveOwnWorkers(actor.TenantAccountId, workerIds, ct);
        if (validWorkers.Count != workerIds.Count || !validWorkers.Any(x => x.Id == parsedForemanWorkerId))
            return CrewResolution.Failure(BadRequest("VALIDATION_CREW_REQUIRED", ("workerIds", "Selected workers are invalid.")));

        var workerNames = validWorkers.ToDictionary(x => x.Id, x => x.DisplayName);
        var previousForemanWorkerId = await _store.GetCurrentForemanWorkerId(order.OrderId, actor.TenantAccountId, ct);
        await _store.UpsertWorkerMobileAssignment(order.OrderId, actor.TenantAccountId, parsedForemanWorkerId, DateTimeOffset.UtcNow, ct);

        return CrewResolution.Success(
            parsedForemanWorkerId,
            workerIds,
            workerNames[parsedForemanWorkerId],
            string.Join(", ", workerIds.Select(id => workerNames[id])),
            IsExecutionStartedOrLater(order.BusinessStatus) && previousForemanWorkerId != parsedForemanWorkerId);
    }

    private async Task<SubcontractorResolution> ResolveSubcontractor(
        OrdersActorContext actor,
        string? subcontractorIdRaw,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(subcontractorIdRaw))
            return new SubcontractorResolution(null, null);

        if (!Guid.TryParse(subcontractorIdRaw, out var parsedSubcontractorId))
            return new SubcontractorResolution(BadRequest("VALIDATION_REQUIRED_FIELD", ("subcontractorId", "Invalid value.")), null);

        var subcontractorExists = await _store.ActiveSubcontractorExists(actor.TenantAccountId, parsedSubcontractorId, ct);
        return subcontractorExists
            ? new SubcontractorResolution(null, parsedSubcontractorId)
            : new SubcontractorResolution(TenantScopeViolation(actor, "orders", "update-stage-data"), null);
    }

    private static OrdersUseCaseResult? ValidatePermission(string normalizedStage, OrdersActorContext actor)
        => normalizedStage switch
        {
            "Inicjalizacja" when actor.Role != OrdersRole.Specjalista => PermissionDenied(actor, "orders", "update-own-stages"),
            "ZbieranieInformacji" when actor.Role is not (OrdersRole.Specjalista or OrdersRole.Koordynator) => PermissionDenied(actor, "orders", "update-own-stages"),
            "WRealizacji" or "WystawianieFaktury" when actor.Role != OrdersRole.Koordynator => PermissionDenied(actor, "orders", "update-stage-3"),
            _ => null,
        };

    private static bool IsExecutionStartedOrLater(string businessStatus)
        => businessStatus is "WRealizacji" or "WystawianieFaktury" or "FakturaWystawiona" or "Zamkniete";

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(new
        {
            code = "TENANT_SCOPE_VIOLATION",
            fieldErrors = new[]
            {
                new { field = "resource", message = resource },
                new { field = "action", message = action },
                new { field = "role", message = actor.RoleWire },
            },
        });

    private static OrdersUseCaseResult PermissionDenied(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.Forbidden(new
        {
            code = "PERMISSION_DENIED",
            fieldErrors = new[]
            {
                new { field = "resource", message = resource },
                new { field = "action", message = action },
                new { field = "role", message = actor.RoleWire },
            },
        });

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(new { code, fieldErrors = Array.Empty<object>() });

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(new { code, fieldErrors = Array.Empty<object>() });

    private static OrdersUseCaseResult BadRequest(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Validation(new
        {
            code,
            fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
        });

    private static OrdersUseCaseResult BadRequest(string code, params OrderWarehouseObjectsValidationError[] fieldErrors)
        => new OrdersUseCaseResult.Validation(new
        {
            code,
            fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
        });

    private sealed record SubcontractorResolution(OrdersUseCaseResult? Error, Guid? SubcontractorId);

    private sealed record CrewResolution(
        OrdersUseCaseResult? Error,
        Guid? ForemanWorkerId,
        List<Guid> WorkerIds,
        string? ResolvedForeman,
        string? ResolvedWorkers,
        bool ForemanChangedAfterExecution)
    {
        public static CrewResolution Failure(OrdersUseCaseResult error)
            => new(error, null, [], null, null, false);

        public static CrewResolution Success(
            Guid? foremanWorkerId,
            List<Guid> workerIds,
            string? resolvedForeman,
            string? resolvedWorkers,
            bool ForemanChangedAfterExecution)
            => new(null, foremanWorkerId, workerIds, resolvedForeman, resolvedWorkers, ForemanChangedAfterExecution);
    }
}
