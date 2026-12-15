using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.UseCases.WorkDocumentation;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;
using Remodul.Orders.Infrastructure.Time;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrdersTransitionStatusCommandHandlerEf(
    DbContext db,
    IOrderDocumentStorage documentStorage,
    IOrderDetailsReadPort orderDetailsReadPort,
    TestClock clock,
    OrdersReadScopeService scopeService,
    OrderWorkDocumentationDocumentStateReader workDocumentationDocumentStateReader,
    OrderCroGasCompletionStateReader croGasCompletionStateReader,
    ModernizationProtocolStateReader modernizationProtocolStateReader,
    OrderActionPushNotifier orderActionPushNotifier)
{
    private readonly DbContext _db = db;
    private readonly IOrderDocumentStorage _documentStorage = documentStorage;
    private readonly IOrderDetailsReadPort _orderDetailsReadPort = orderDetailsReadPort;
    private readonly TestClock _clock = clock;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly OrderWorkDocumentationDocumentStateReader _workDocumentationDocumentStateReader = workDocumentationDocumentStateReader;
    private readonly OrderCroGasCompletionStateReader _croGasCompletionStateReader = croGasCompletionStateReader;
    private readonly ModernizationProtocolStateReader _modernizationProtocolStateReader = modernizationProtocolStateReader;
    private readonly OrderActionPushNotifier _orderActionPushNotifier = orderActionPushNotifier;

    public async Task<OrdersUseCaseResult> TransitionOrderStatus(
        Guid orderId,
        OrderTransitionAction transitionAction,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
            return NotFound("ORDER_NOT_FOUND");

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
            return TenantScopeViolation(actor, "orders", $"transition:{OrderTransitionActionMapper.ToWire(transitionAction)}");

        var actionWire = OrderTransitionActionMapper.ToWire(transitionAction);
        if (!OrdersV2WorkflowRules.HasTransitionPermission(actor.RoleWire, actionWire))
        {
            return new OrdersUseCaseResult.Forbidden(
                Results.Json(
                    new
                    {
                        code = "PERMISSION_DENIED",
                        fieldErrors = new[]
                        {
                            new { field = "resource", message = "orders" },
                            new { field = "action", message = $"transition:{actionWire}" },
                            new { field = "role", message = actor.RoleWire },
                        },
                    },
                    statusCode: StatusCodes.Status403Forbidden));
        }

        if (!OrdersV2WorkflowRules.CanTransition(order.BusinessStatus, actionWire))
            return Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");

        if (!OrderStatusMapper.TryParse(order.BusinessStatus, out var currentStatus))
            return BadRequest("VALIDATION_TRANSITION_NOT_ALLOWED");

        var canApplyPenalty = _clock.GetToday() > order.ExecutionDate.AddDays(-3)
                              && !await HasApprovedException(order.Id, ct);
        OrderWorkDocumentationSealState? sealStateForExecutionDone = null;

        switch (transitionAction)
        {
            case OrderTransitionAction.CompleteTechnicalDataBefore72h:
                if (order.FormStage != "ZbieranieInformacji")
                    return Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");
                break;
            case OrderTransitionAction.StartExecution:
            {
                var coordinatorStage2 = await GetCoordinatorStage2Progress(
                    order.Id,
                    order.ContractorAccountId,
                    ct);

                if (!coordinatorStage2.Complete)
                    return Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");
                break;
            }
            case OrderTransitionAction.MarkExecutionDone:
            {
                var croGasFailure = await ValidateCroGasReady(order.Id, ct);
                if (croGasFailure is not null)
                    return croGasFailure;

                sealStateForExecutionDone = await _workDocumentationDocumentStateReader.GetSealState(order.Id, ct);
                if (sealStateForExecutionDone.IsSealed)
                    return Conflict("VALIDATION_WORK_DOCUMENTATION_ALREADY_SEALED");

                var missingFields = new List<(string Field, string Message)>();
                if (!sealStateForExecutionDone.GeneratedPdfIsCurrent)
                    missingFields.Add(("generatedWorkDocumentationPdf", "Current generated PDF is required."));
                if (!sealStateForExecutionDone.ApprovalIsValid)
                    missingFields.Add(("workDocumentationApproval", "Valid coordinator approval is required."));

                var modernizationProtocolState = await _modernizationProtocolStateReader.Read(order.Id, ct);
                if (!modernizationProtocolState.IsApproved)
                    missingFields.Add(("modernizationProtocolReviewStatus", "Approved modernization protocol is required."));

                if (missingFields.Count > 0)
                    return ConflictWithFields(missingFields.ToArray());

                break;
            }
            case OrderTransitionAction.MarkInvoiceIssued:
            {
                var croGasFailure = await ValidateCroGasReady(order.Id, ct);
                if (croGasFailure is not null)
                    return croGasFailure;

                // Lifecycle cutover: invoice readiness now depends on the
                // approved Example demolition protocol. The work-documentation
                // PDF still has to exist as the source for protocol generation
                // and the sealed historical archive, but the partner signs the
                // modernization protocol package instead of the work document.
                var missingFields = new List<(string Field, string Message)>();
                var modernizationProtocolState = await _modernizationProtocolStateReader.Read(order.Id, ct);
                if (!modernizationProtocolState.IsApproved)
                    missingFields.Add(("modernizationProtocolReviewStatus", "Approved modernization protocol is required."));

                var workDocumentationState = await _workDocumentationDocumentStateReader.GetSealState(order.Id, ct);
                var sealedWorkDocumentationAvailable = await HasStoredPdf(workDocumentationState.SealedPdf?.StoredPath, ct);
                if (!sealedWorkDocumentationAvailable)
                {
                    var generatedWorkDocumentationAvailable = await HasStoredPdf(workDocumentationState.GeneratedPdf?.StoredPath, ct)
                        && workDocumentationState.GeneratedPdfIsCurrent;
                    if (!generatedWorkDocumentationAvailable)
                        missingFields.Add(("generatedWorkDocumentationPdf", "Current generated PDF is required."));

                    if (!workDocumentationState.ApprovalIsValid)
                        missingFields.Add(("workDocumentationApproval", "Valid coordinator approval is required."));
                }

                if (missingFields.Count > 0)
                    return ConflictWithFields(missingFields.ToArray());

                break;
            }
        }

        if (!OrderWorkflowTransitionEngine.TryApply(currentStatus, transitionAction, canApplyPenalty, out var transition)
            || transition is null)
            return Conflict("VALIDATION_TRANSITION_NOT_ALLOWED");

        order.BusinessStatus = OrderStatusMapper.ToWire(transition.NewStatus);
        if (transition.NewFormStage.HasValue)
            order.FormStage = OrderFormStageMapper.ToWire(transition.NewFormStage.Value);
        if (transition.ShouldApplyPenalty)
            order.Penalty72hApplied = true;

        if (transitionAction == OrderTransitionAction.MarkExecutionDone)
        {
            var sealError = await AddSealedWorkDocumentationHistory(order.Id, actor, sealStateForExecutionDone, ct);
            if (sealError is not null)
                return sealError;
        }

        var historyIdsByEventType = new Dictionary<string, Guid>(StringComparer.Ordinal);
        foreach (var eventType in transition.Events)
        {
            var eventWire = OrdersHistoryEventTypeMapper.ToWire(eventType);
            historyIdsByEventType[eventWire] = AddHistory(
                order.Id,
                actor,
                eventWire,
                BuildTransitionHistoryPayload(transitionAction, eventType));
        }

        order.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);
        await DispatchOrderActionPushesIfNeeded(order, transitionAction, actor, historyIdsByEventType, ct);

        return await _orderDetailsReadPort.GetOrder(orderId, actor, ct);
    }

    private async Task DispatchOrderActionPushesIfNeeded(
        OrderV2OrderEntity order,
        OrderTransitionAction transitionAction,
        OrdersActorContext actor,
        IReadOnlyDictionary<string, Guid> historyIdsByEventType,
        CancellationToken ct)
    {
        if (transitionAction == OrderTransitionAction.SubmitMinimumData
            && historyIdsByEventType.TryGetValue("OrderSubmitted", out var submittedHistoryId))
        {
            var version = submittedHistoryId.ToString("D");
            await _orderActionPushNotifier.NotifyCoordinators(
                order,
                "NewOrder",
                "Nowe zlecenie",
                $"/tasks/{order.Id}?event=new-order",
                version,
                data: null,
                ct);
            await _orderActionPushNotifier.NotifyPartner(
                order,
                "PartnerNewOrder",
                "Nowe zlecenie do obslugi",
                $"/tasks/{order.Id}",
                version,
                data: null,
                ct);
            return;
        }

        if (transitionAction == OrderTransitionAction.CancelOrder
            && actor.Role == OrdersRole.Specjalista
            && historyIdsByEventType.TryGetValue("OrderCancelled", out var cancelledHistoryId))
        {
            await _orderActionPushNotifier.NotifyCoordinators(
                order,
                "SpecialistResigned",
                "Rezygnacja z zlecenia przez specjaliste",
                $"/tasks/{order.Id}?event=specialist-resigned",
                cancelledHistoryId.ToString("D"),
                data: null,
                ct);
            return;
        }

        if (transitionAction == OrderTransitionAction.StartExecution
            && historyIdsByEventType.TryGetValue("ExecutionStarted", out var executionStartedHistoryId))
        {
            await _orderActionPushNotifier.NotifyForeman(
                order,
                "ForemanNewOrder",
                "Masz nowe zlecenie",
                $"/tasks/{order.Id}",
                executionStartedHistoryId.ToString("D"),
                data: null,
                ct);
        }
    }

    private Guid AddHistory(Guid orderId, OrdersActorContext actor, string eventType, object? payload = null)
    {
        var historyId = Guid.NewGuid();
        _db.Set<OrderV2HistoryEntryEntity>().Add(new OrderV2HistoryEntryEntity
        {
            Id = historyId,
            OrderId = orderId,
            OccurredAt = DateTimeOffset.UtcNow,
            EventType = eventType,
            ActorRole = actor.RoleWire,
            ActorAccountId = actor.AccountId,
            PayloadJson = payload is null ? null : System.Text.Json.JsonSerializer.Serialize(payload),
        });
        return historyId;
    }

    private static object? BuildTransitionHistoryPayload(OrderTransitionAction transitionAction, OrdersHistoryEventType eventType)
    {
        if (transitionAction == OrderTransitionAction.StartExecution && eventType == OrdersHistoryEventType.ExecutionStarted)
        {
            // Persist the workflow gate explicitly so later readers do not infer that DURING is already active.
            return new
            {
                workflowGate = "before_partner_confirmation",
                duringUnlocked = false,
            };
        }

        return null;
    }

    private async Task<OrdersUseCaseResult?> AddSealedWorkDocumentationHistory(
        Guid orderId,
        OrdersActorContext actor,
        OrderWorkDocumentationSealState? sealState,
        CancellationToken ct)
    {
        var generatedPdf = sealState?.GeneratedPdf;
        if (generatedPdf is null || string.IsNullOrWhiteSpace(generatedPdf.StoredPath))
            return ConflictWithFields(("generatedWorkDocumentationPdf", "Current generated PDF is required."));

        if (!_documentStorage.IsPathWithinRoot(generatedPdf.StoredPath))
            return Conflict("VALIDATION_WORK_DOCUMENTATION_PATH_INVALID");

        if (!await _documentStorage.Exists(generatedPdf.StoredPath, ct))
            return ConflictWithFields(("generatedWorkDocumentationPdf", "Current generated PDF is required."));

        await using var source = await _documentStorage.OpenRead(generatedPdf.StoredPath, ct);
        if (source is null)
            return ConflictWithFields(("generatedWorkDocumentationPdf", "Current generated PDF is required."));

        var displayFileName = OrdersV2FileStorageRules.SanitizePdfDisplayFileName(generatedPdf.FileName, "sealed-work-documentation.pdf");
        var safeFileName = OrdersV2FileStorageRules.BuildTimestampedPdfStorageFileName(displayFileName, "sealed-work-documentation.pdf");
        var storedPath = _documentStorage.BuildStoredPath(
            orderId,
            WorkDocumentationVocabulary.ToStorageFolder(WorkDocumentationStorageFolder.SealedPdf),
            safeFileName);
        await _documentStorage.Save(storedPath, source, ct);

        var sealedAtUtc = DateTimeOffset.UtcNow;
        AddHistory(
            orderId,
            actor,
            WorkDocumentationVocabulary.ToWire(WorkDocumentationEventKind.ExecutionSealed),
            new
            {
                fileName = displayFileName,
                storedPath,
                sealedAtUtc = sealedAtUtc.ToString("O"),
                sealedByUserId = actor.AccountId,
                sourceFingerprint = generatedPdf.SourceFingerprint,
            });

        return null;
    }

    private async Task<OrdersUseCaseResult?> ValidateCroGasReady(Guid orderId, CancellationToken ct)
    {
        var croGasState = await _croGasCompletionStateReader.Read(orderId, ct);
        return croGasState.RequiresCoordinatorCompletion
            ? Conflict(
                "VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED",
                ("croGas", "Coordinator must complete CRO gas before continuing."))
            : null;
    }

    private async Task<OrderV2HistoryEntryEntity?> GetLatestHistoryEntry(Guid orderId, string eventType, CancellationToken ct)
        => await _db.Set<OrderV2HistoryEntryEntity>()
            .AsNoTracking()
            .Where(x => x.OrderId == orderId && x.EventType == eventType)
            .OrderByDescending(x => x.OccurredAt)
            .ThenByDescending(x => x.Id)
            .FirstOrDefaultAsync(ct);

    private async Task<bool> HasApprovedException(Guid orderId, CancellationToken ct)
        => await _db.Set<OrderV2ExceptionDecisionEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.OrderId == orderId && x.Decision == OrderExceptionDecisionMapper.ToWire(OrderExceptionDecision.Approved),
                ct);

    private async Task<bool> HasStoredPdf(string? storedPath, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(storedPath))
            return false;

        return _documentStorage.IsPathWithinRoot(storedPath)
               && await _documentStorage.Exists(storedPath, ct);
    }

    private async Task<CoordinatorStage2Progress> GetCoordinatorStage2Progress(Guid orderId, Guid contractorAccountId, CancellationToken ct)
    {
        var technicalEntry = await GetLatestHistoryEntry(orderId, "TechnicalDataUpdated", ct);
        var technicalPayload = OrdersV2PayloadRules.ParsePayload(technicalEntry?.PayloadJson);
        var hasDelegation = await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .AnyAsync(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId, ct);

        var coordinatorEntry = await GetLatestHistoryEntry(orderId, "CoordinatorDataCollectionUpdated", ct);
        var coordinatorPayload = OrdersV2PayloadRules.ParsePayload(coordinatorEntry?.PayloadJson);
        var specialistDataComplete = OrdersV2PayloadRules.HasCompleteTechnicalData(technicalPayload, OrdersV2PayloadRules.DefaultTechnicalDataRequiredFields);
        var warehouseObjectsRequired = OrdersV2PayloadRules.ReadPayloadBool(technicalPayload, "warehouseTransportRequired");
        var warehouseObjectsSatisfied = !warehouseObjectsRequired || await _db.Set<OrderV2WarehouseDeliveryObjectEntity>()
            .AsNoTracking()
            .AnyAsync(x => x.OrderId == orderId && x.ContractorAccountId == contractorAccountId && x.TransportToWarehouse, ct);
        var coordinatorInputsSatisfied = OrdersV2PayloadRules.HasCompleteCoordinatorData(coordinatorPayload, hasDelegation);
        var subcontractorCrewSatisfied = !hasDelegation || await _db.Set<OrderV2SubcontractorAssignmentEntity>()
            .AsNoTracking()
            .AnyAsync(
                x => x.OrderId == orderId
                     && x.ContractorAccountId == contractorAccountId
                     && x.CrewStatus == OrderCrewStatusMapper.ToWire(OrderCrewStatus.Completed),
                ct);

        return CoordinatorStage2ProgressCalculator.Compute(
            specialistDataComplete,
            warehouseObjectsRequired,
            warehouseObjectsSatisfied,
            hasDelegation,
            coordinatorInputsSatisfied,
            subcontractorCrewSatisfied);
    }

    private static OrdersUseCaseResult TenantScopeViolation(OrdersActorContext actor, string resource, string action)
        => new OrdersUseCaseResult.TenantScopeViolation(
            Results.Json(
                new
                {
                    code = "TENANT_SCOPE_VIOLATION",
                    fieldErrors = new[]
                    {
                        new { field = "resource", message = resource },
                        new { field = "action", message = action },
                        new { field = "role", message = actor.RoleWire },
                    },
                },
                statusCode: StatusCodes.Status403Forbidden));

    private static OrdersUseCaseResult Conflict(string code)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult Conflict(string code, params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult ConflictWithFields(params (string Field, string Message)[] fieldErrors)
        => new OrdersUseCaseResult.Conflict(
            Results.Json(
                new
                {
                    code = "VALIDATION_REQUIRED_FIELD",
                    fieldErrors = fieldErrors.Select(x => new { field = x.Field, message = x.Message }).ToArray(),
                },
                statusCode: StatusCodes.Status409Conflict));

    private static OrdersUseCaseResult BadRequest(string code)
        => new OrdersUseCaseResult.Validation(
            Results.Json(
                new
                {
                    code,
                    fieldErrors = Array.Empty<object>(),
                },
                statusCode: StatusCodes.Status400BadRequest));

    private static OrdersUseCaseResult NotFound(string code)
        => new OrdersUseCaseResult.NotFound(
            Results.Json(new { code, fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound));
}
