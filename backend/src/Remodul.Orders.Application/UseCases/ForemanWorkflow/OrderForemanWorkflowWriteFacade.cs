using Remodul.Orders.Application.Ports;
using Remodul.Orders.Application.UseCases.Common;
using Remodul.Orders.Application.UseCases.OrdersCore;

namespace Remodul.Orders.Application.UseCases.ForemanWorkflow;

public sealed class OrderForemanWorkflowWriteFacade(
    ForemanIssueUseCases issueUseCases,
    ForemanWorkflowUseCases workflowUseCases,
    ForemanMediaUseCases mediaUseCases,
    ForemanDuringUseCases duringUseCases,
    ForemanCroGasUseCases croGasUseCases,
    ForemanAdditionalNoteUseCases additionalNoteUseCases,
    ForemanMobileSyncUseCase mobileSyncUseCase,
    IOrderForemanNotificationPort notificationPort,
    IOrdersUnitOfWork unitOfWork)
    : IOrderForemanWorkflowWritePort
{
    public Task<OrdersUseCaseResult> InitMedia(
        Guid orderId,
        string clientMediaId,
        string context,
        string? objectId,
        string? shotKey,
        string mime,
        long size,
        string? sha256,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => mediaUseCases.InitMedia(orderId, clientMediaId, context, objectId, shotKey, mime, size, sha256, mutationId, actor, ct);

    public Task<OrdersUseCaseResult> UploadMediaContent(
        Guid orderId,
        string mediaId,
        string contentType,
        Stream content,
        long? contentLength,
        OrdersActorContext actor,
        CancellationToken ct)
        => mediaUseCases.UploadMediaContent(orderId, mediaId, contentType, content, contentLength, actor, ct);

    public Task<OrdersUseCaseResult> CompleteMedia(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => mediaUseCases.CompleteMedia(orderId, mediaId, mutationId, tagKind, tagValue, additionalTags, actor, ct), ct);

    public Task<OrdersUseCaseResult> CompleteMediaReplacement(
        Guid orderId,
        string mediaId,
        string replacementMediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(
            orderId,
            () => mediaUseCases.CompleteMediaReplacement(orderId, mediaId, replacementMediaId, mutationId, tagKind, tagValue, additionalTags, actor, ct),
            ct);

    public Task<OrdersUseCaseResult> UpdateMediaTags(
        Guid orderId,
        string mediaId,
        string? mutationId,
        string? tagKind,
        string? tagValue,
        IReadOnlyList<ForemanPhotoTagDto> additionalTags,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => mediaUseCases.UpdateMediaTags(orderId, mediaId, mutationId, tagKind, tagValue, additionalTags, actor, ct), ct);

    public Task<OrdersUseCaseResult> ArchiveMedia(
        Guid orderId,
        string mediaId,
        string reason,
        string? replacementMediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => mediaUseCases.ArchiveMedia(orderId, mediaId, reason, replacementMediaId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> UpsertDuringObject(
        Guid orderId,
        string objectId,
        string name,
        bool isClientWarehouse,
        bool isMissingOnStore,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => duringUseCases.UpsertDuringObject(orderId, objectId, name, isClientWarehouse, isMissingOnStore, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> CancelDuringObject(
        Guid orderId,
        string objectId,
        string reason,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => duringUseCases.CancelDuringObject(orderId, objectId, reason, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> RestoreDuringObject(
        Guid orderId,
        string objectId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => duringUseCases.RestoreDuringObject(orderId, objectId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> DeleteDuringObject(
        Guid orderId,
        string objectId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => duringUseCases.DeleteDuringObject(orderId, objectId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> UpsertDuringShot(
        Guid orderId,
        string objectId,
        string shotKey,
        string? clientPhotoId,
        string? mediaId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => duringUseCases.UpsertDuringShot(orderId, objectId, shotKey, clientPhotoId, mediaId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> ReportTowarIssue(
        Guid orderId,
        int photosCount,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => issueUseCases.ReportTowarIssue(orderId, photosCount, note, mutationId, actor, ct);

    public Task<OrdersUseCaseResult> ReportScopeIssue(
        Guid orderId,
        string scopeType,
        int photosCount,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => issueUseCases.ReportScopeIssue(orderId, scopeType, photosCount, note, mutationId, actor, ct);

    public Task<OrdersUseCaseResult> DecideScopeIssue(
        Guid orderId,
        string requestId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => issueUseCases.DecideScopeIssue(orderId, requestId, decision, note, mutationId, actor, ct);

    public Task<OrdersUseCaseResult> ProcessMobileSyncBatch(
        IReadOnlyList<MobileSyncBatchMutation> mutations,
        OrdersActorContext actor,
        CancellationToken ct)
        => unitOfWork.ExecuteAtomicallyAsync(
            () => mobileSyncUseCase.ProcessBatch(mutations, actor, ct),
            result => BuildNotificationsForOrders(
                result,
                mutations.Select(x => x.OrderId).Distinct(),
                ct),
            ct);

    public Task<OrdersUseCaseResult> StartBefore(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => workflowUseCases.StartBefore(orderId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> SubmitBefore(
        Guid orderId,
        IReadOnlyList<string> activeClientMediaIds,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => workflowUseCases.SubmitBefore(orderId, activeClientMediaIds, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> SubmitAfter(
        Guid orderId,
        IReadOnlyList<string> activeClientMediaIds,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => workflowUseCases.SubmitAfter(orderId, activeClientMediaIds, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> FinalizeAfter(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => workflowUseCases.FinalizeAfter(orderId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> CompleteDuring(
        Guid orderId,
        IReadOnlyList<ForemanDuringObjectSnapshotDto> objects,
        ForemanCroGasSnapshotDto? croGas,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => duringUseCases.CompleteDuring(orderId, objects, croGas, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> SaveDuringCroGas(
        Guid orderId,
        ForemanCroGasSnapshotDto croGas,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => croGasUseCases.SaveDuringCroGas(orderId, croGas, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> ClearDuringCroGas(
        Guid orderId,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => croGasUseCases.ClearDuringCroGas(orderId, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> AddAdditionalNote(
        Guid orderId,
        string body,
        string mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => additionalNoteUseCases.Add(orderId, body, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> DecideBefore(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => workflowUseCases.DecideBefore(orderId, decision, note, mutationId, actor, ct), ct);

    public Task<OrdersUseCaseResult> DecideAfter(
        Guid orderId,
        string decision,
        string? note,
        string? mutationId,
        OrdersActorContext actor,
        CancellationToken ct)
        => ExecuteWorkflowMutation(orderId, () => workflowUseCases.DecideAfter(orderId, decision, note, mutationId, actor, ct), ct);

    // Foreman mutation + workflow event commit atomically in one transaction (Z1).
    private Task<OrdersUseCaseResult> ExecuteWorkflowMutation(
        Guid orderId,
        Func<Task<OrdersUseCaseResult>> action,
        CancellationToken ct)
        => unitOfWork.ExecuteAtomicallyAsync(
            action,
            result => BuildNotificationsForOrders(result, [orderId], ct),
            ct);

    private async Task<IReadOnlyList<OrdersRealtimeNotification>> BuildNotificationsForOrders(
        OrdersUseCaseResult result,
        IEnumerable<Guid> orderIds,
        CancellationToken ct)
    {
        if (result is not OrdersUseCaseResult.Success)
            return [];

        var notifications = new List<OrdersRealtimeNotification>();
        foreach (var orderId in orderIds)
        {
            notifications.Add(await notificationPort.BuildWorkflowChanged(orderId, ct));
        }

        return notifications;
    }
}
