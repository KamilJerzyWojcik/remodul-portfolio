using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;
using Remodul.Orders.Application.Workflow;
using Remodul.Orders.Domain.Workflow;
using Remodul.Orders.Infrastructure.OrdersV2;

namespace Remodul.Orders.Infrastructure.Persistence;

public sealed class OrderForemanWorkflowQueryHandlerEf(
    DbContext db,
    OrdersReadScopeService scopeService,
    DuringObjectTopologyReader duringObjectTopologyReader,
    IOrderForemanHistoryStore foremanHistoryStore,
    OrderForemanMediaPreviewQuery mediaPreviewQuery,
    OrderForemanWorkflowAttemptProjectionBuilder attemptProjectionBuilder,
    OrderForemanWorkflowMediaProjectionBuilder mediaProjectionBuilder,
    OrderForemanWorkflowDuringProjectionBuilder duringProjectionBuilder,
    OrderForemanWorkflowCroGasProjectionBuilder croGasProjectionBuilder)
{
    private readonly DbContext _db = db;
    private readonly OrdersReadScopeService _scopeService = scopeService;
    private readonly DuringObjectTopologyReader _duringObjectTopologyReader = duringObjectTopologyReader;
    private readonly IOrderForemanHistoryStore _foremanHistoryStore = foremanHistoryStore;
    private readonly OrderForemanMediaPreviewQuery _mediaPreviewQuery = mediaPreviewQuery;
    private readonly OrderForemanWorkflowAttemptProjectionBuilder _attemptProjectionBuilder = attemptProjectionBuilder;
    private readonly OrderForemanWorkflowMediaProjectionBuilder _mediaProjectionBuilder = mediaProjectionBuilder;
    private readonly OrderForemanWorkflowDuringProjectionBuilder _duringProjectionBuilder = duringProjectionBuilder;
    private readonly OrderForemanWorkflowCroGasProjectionBuilder _croGasProjectionBuilder = croGasProjectionBuilder;

    public async Task<OrdersUseCaseResult> GetForemanWorkflow(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var (order, error) = await LoadOrderInScope(orderId, actor, ct);
        if (error is not null)
            return error;

        var projection = await BuildProjection(order!, actor, ct);
        var response = new OrderForemanWorkflowResponse(
            OrderId: order!.Id,
            ForemanWorkflowStatus: projection.ForemanWorkflowStatus,
            PartnerContact: projection.PartnerContact,
            StepStatuses: projection.StepStatuses,
            NextAction: projection.StatusInfo.NextAction,
            ForemanCompletionState: projection.ForemanCompletionState,
            BeforePartnerConfirmation: projection.BeforePartnerConfirmation,
            AfterPartnerConfirmation: projection.AfterPartnerConfirmation,
            BeforeApproval: projection.BeforeApproval,
            WorkflowProgress: projection.WorkflowProgress,
            DuringCompletion: projection.DuringCompletion,
            CroGas: projection.CroGas,
            MediaSummary: projection.MediaSummary,
            LatestBeforeAttempt: projection.LatestBeforeAttempt,
            BeforeAttempts: projection.BeforeAttempts,
            BeforeDraft: projection.BeforeDraft,
            LatestAfterAttempt: projection.LatestAfterAttempt,
            AfterAttempts: projection.AfterAttempts,
            AfterDraft: projection.AfterDraft,
            BeforePhotos: projection.BeforePhotos,
            AfterPhotos: projection.AfterPhotos,
            DuringObjects: projection.DuringObjects,
            AdditionalNotes: projection.AdditionalNotes);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    public async Task<OrdersUseCaseResult> GetForemanWorkflowStatus(Guid orderId, OrdersActorContext actor, CancellationToken ct)
    {
        var (order, error) = await LoadOrderInScope(orderId, actor, ct);
        if (error is not null)
            return error;

        var projection = await BuildProjection(order!, actor, ct);
        var response = new OrderForemanWorkflowStatusResponse(
            OrderId: order!.Id,
            ForemanWorkflowStatus: projection.ForemanWorkflowStatus,
            NextAction: projection.StatusInfo.NextAction,
            ForemanCompletionState: projection.ForemanCompletionState,
            BeforePartnerConfirmation: projection.BeforePartnerConfirmation,
            AfterPartnerConfirmation: projection.AfterPartnerConfirmation,
            BeforeApproval: projection.BeforeApproval,
            WorkflowProgress: projection.WorkflowProgress,
            WaitingOwner: projection.StatusInfo.WaitingOwner,
            WaitingReason: projection.StatusInfo.WaitingReason,
            WaitingSlaMinutes: projection.StatusInfo.WaitingSlaMinutes);

        return new OrdersUseCaseResult.Success(Results.Ok(response));
    }

    public async Task<OrdersUseCaseResult> DownloadForemanMediaPreview(
        Guid orderId,
        string mediaId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(mediaId))
        {
            return new OrdersUseCaseResult.Validation(
                Results.Json(
                    new
                    {
                        code = "VALIDATION_REQUIRED_FIELD",
                        fieldErrors = new[] { new { field = "mediaId", message = "Required." } },
                    },
                    statusCode: StatusCodes.Status400BadRequest));
        }

        var (order, error) = await LoadOrderInScope(orderId, actor, ct);
        if (error is not null)
            return error;

        return await _mediaPreviewQuery.Download(order!, mediaId, ct);
    }

    private async Task<ForemanWorkflowProjection> BuildProjection(
        OrderV2OrderEntity order,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var workflowStateEntity = await OrderForemanWorkflowStateStore.GetOrCreate(_db, order, ct);
        var workflowState = OrderForemanWorkflowStateStore.ToState(workflowStateEntity);

        var towarIssueReported = await _foremanHistoryStore.Exists(order.Id, ForemanHistoryEventKind.IssueTowarReported, ct);
        var scopeIssueReportedCount = await _foremanHistoryStore.Count(order.Id, ForemanHistoryEventKind.IssueScopeReported, ct);
        var scopeIssueDecidedCount = await _foremanHistoryStore.Count(order.Id, ForemanHistoryEventKind.IssueScopeDecided, ct);

        var rawForemanWorkflowStatus = OrderForemanWorkflowStatusProjection.ComputeRawStatus(
            order.BusinessStatus,
            workflowState,
            towarIssueReported,
            scopeIssueReportedCount > scopeIssueDecidedCount);
        var foremanCompletionState = OrderForemanWorkflowStatusProjection.ComputeCompletionState(order.BusinessStatus, workflowState);
        var foremanWorkflowStatus = OrderForemanWorkflowStatusProjection.BuildVisibleStatus(rawForemanWorkflowStatus, foremanCompletionState);
        var beforeAttempts = await _attemptProjectionBuilder.BuildBeforeAttempts(order.Id, ct);
        var afterAttempts = await _attemptProjectionBuilder.BuildAfterAttempts(order.Id, ct);
        var partnerContact = await BuildPartnerContact(order, ct);
        var beforePartnerConfirmation = OrderForemanWorkflowStatusProjectionBuilder.BuildBeforePartnerConfirmation(workflowState, beforeAttempts.FirstOrDefault()?.DecisionNote);
        var afterPartnerConfirmation = OrderForemanWorkflowStatusProjectionBuilder.BuildAfterPartnerConfirmation(workflowState, afterAttempts);
        var beforeApproval = OrderForemanWorkflowStatusProjectionBuilder.BuildBeforeApproval(workflowState);
        var stepStatuses = OrderForemanWorkflowStatusProjectionBuilder.BuildStepStatuses(workflowState, rawForemanWorkflowStatus, foremanCompletionState);
        var statusInfo = OrderForemanWorkflowStatusProjectionBuilder.BuildStatusInfo(rawForemanWorkflowStatus, workflowState, beforeApproval, foremanCompletionState);
        var workflowProgress = OrderForemanWorkflowStatusProjectionBuilder.BuildWorkflowProgress(workflowState, stepStatuses, foremanCompletionState, actor);
        var completedMedia = await _mediaProjectionBuilder.LoadCompletedMedia(order.Id, ct);
        var mediaSummary = OrderForemanWorkflowMediaProjectionBuilder.BuildMediaSummary(completedMedia);
        var beforePhotos = OrderForemanWorkflowMediaProjectionBuilder.BuildStepPhotos(
            completedMedia,
            ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.Before));
        var afterPhotos = OrderForemanWorkflowMediaProjectionBuilder.BuildStepPhotos(
            completedMedia,
            ForemanWorkflowVocabularyWireMapper.ToWire(ForemanMediaContext.After));
        var beforeDraft = OrderForemanWorkflowMediaProjectionBuilder.BuildBeforeDraft(workflowState, beforeAttempts, beforePhotos);
        var afterDraft = OrderForemanWorkflowMediaProjectionBuilder.BuildAfterDraft(afterAttempts, afterPhotos);
        var duringTopology = await _duringObjectTopologyReader.Read(order.Id, ct);
        var warehouseReceiptSlotsByObjectId = await _duringProjectionBuilder.LoadWarehousemanReceiptSlotsByObject(order.Id, ct);
        var duringObjects = OrderForemanWorkflowDuringProjectionBuilder.BuildDuringObjects(duringTopology, completedMedia, warehouseReceiptSlotsByObjectId);
        var croGas = await _croGasProjectionBuilder.BuildCroGas(order.Id, completedMedia, ct);
        var duringCompletion = OrderForemanWorkflowDuringProjectionBuilder.BuildDuringCompletion(duringObjects, croGas);
        var additionalNotes = await BuildAdditionalNotes(order.Id, ct);

        return new ForemanWorkflowProjection(
            ForemanWorkflowStatus: foremanWorkflowStatus,
            PartnerContact: partnerContact,
            ForemanCompletionState: foremanCompletionState,
            BeforePartnerConfirmation: beforePartnerConfirmation,
            AfterPartnerConfirmation: afterPartnerConfirmation,
            BeforeApproval: beforeApproval,
            StepStatuses: stepStatuses,
            WorkflowProgress: workflowProgress,
            StatusInfo: statusInfo,
            DuringCompletion: duringCompletion,
            CroGas: croGas,
            MediaSummary: mediaSummary,
            LatestBeforeAttempt: beforeAttempts.FirstOrDefault(),
            BeforeAttempts: beforeAttempts,
            BeforeDraft: beforeDraft,
            LatestAfterAttempt: afterAttempts.FirstOrDefault(),
            AfterAttempts: afterAttempts,
            AfterDraft: afterDraft,
            BeforePhotos: beforePhotos,
            AfterPhotos: afterPhotos,
            DuringObjects: duringObjects,
            AdditionalNotes: additionalNotes);
    }

    private async Task<List<OrderForemanWorkflowAdditionalNoteResponse>> BuildAdditionalNotes(Guid orderId, CancellationToken ct)
    {
        var entries = await _foremanHistoryStore.FindEventPayloads(
            orderId,
            [ForemanHistoryEventKind.AdditionalNoteAdded],
            ct);

        return entries
            .Select(ReadAdditionalNote)
            .Where(note => note is not null)
            .Select(note => note!)
            .ToList();
    }

    private static OrderForemanWorkflowAdditionalNoteResponse? ReadAdditionalNote(ForemanHistoryEventPayloadEntry entry)
    {
        if (string.IsNullOrWhiteSpace(entry.PayloadJson))
            return null;

        try
        {
            using var document = JsonDocument.Parse(entry.PayloadJson);
            var root = document.RootElement;
            if (!root.TryGetProperty("body", out var bodyElement) || bodyElement.ValueKind != JsonValueKind.String)
                return null;

            var body = bodyElement.GetString();
            if (string.IsNullOrWhiteSpace(body))
                return null;

            var mutationId = root.TryGetProperty("mutationId", out var mutationIdElement)
                             && mutationIdElement.ValueKind == JsonValueKind.String
                ? NormalizeOptionalString(mutationIdElement.GetString())
                : null;

            return new OrderForemanWorkflowAdditionalNoteResponse(
                NoteId: entry.Id.ToString("N"),
                Body: body.Trim(),
                CreatedAt: entry.OccurredAt.ToString("O"),
                AddedByRole: entry.ActorRole,
                MutationId: mutationId);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private async Task<OrderForemanPartnerContactResponse?> BuildPartnerContact(OrderV2OrderEntity order, CancellationToken ct)
    {
        var contact = await _db.Set<OrderV2PartnerContactEntity>()
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.AccountId == order.PartnerId && x.TenantAccountId == order.ClientAccountId, ct);
        if (contact is null)
            return null;

        var fullName = $"{contact.FirstName} {contact.LastName}".Trim();
        return new OrderForemanPartnerContactResponse(
            FullName: string.IsNullOrWhiteSpace(fullName) ? null : fullName,
            Phone: NormalizeOptionalString(contact.Phone));
    }

    private async Task<(OrderV2OrderEntity? Order, OrdersUseCaseResult? Error)> LoadOrderInScope(
        Guid orderId,
        OrdersActorContext actor,
        CancellationToken ct)
    {
        var order = await _db.Set<OrderV2OrderEntity>().SingleOrDefaultAsync(x => x.Id == orderId, ct);
        if (order is null)
        {
            return (
                null,
                new OrdersUseCaseResult.NotFound(
                    Results.Json(new { code = "ORDER_NOT_FOUND", fieldErrors = Array.Empty<object>() }, statusCode: StatusCodes.Status404NotFound)));
        }

        if (!await _scopeService.IsOrderInActorScope(actor, order, ct))
        {
            return (
                null,
                new OrdersUseCaseResult.TenantScopeViolation(
                    Results.Json(
                        new
                        {
                            code = "TENANT_SCOPE_VIOLATION",
                            fieldErrors = new[]
                            {
                                new { field = "resource", message = "orders" },
                                new { field = "action", message = "read" },
                                new { field = "role", message = actor.RoleWire },
                            },
                        },
                        statusCode: StatusCodes.Status403Forbidden)));
        }

        return (order, null);
    }

    private static string? NormalizeOptionalString(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
